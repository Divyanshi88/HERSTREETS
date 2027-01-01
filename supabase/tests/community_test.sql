-- Every check raises on failure, and run.sh stops at the first error.
create schema test;
grant usage on schema test to anon, authenticated;
create function test.login(p_user text) returns void language sql
as $$ select set_config('request.jwt.claim.sub', p_user, false) $$;
create function test.ok(p_pass boolean, p_name text) returns void language plpgsql
as $$ begin if p_pass is not true then raise exception 'FAILED: %', p_name; end if; raise notice 'ok: %', p_name; end $$;
create function test.fails(p_sql text, p_message text) returns void language plpgsql as $$
begin
    begin execute p_sql;
    exception when others then
        if sqlerrm ilike '%' || p_message || '%' then raise notice 'ok: refused (%)', p_message; return; end if;
        raise exception 'FAILED: expected "%", got "%"', p_message, sqlerrm;
    end;
    raise exception 'FAILED: was allowed: %', p_sql;
end $$;
-- One short call for a valid submission.
create function test.submit(p_slug text default 'poorly_lit', p_age interval default '0') returns uuid language sql as $$
    select public.submit_report(v.category_id, v.id, 28.61293, 77.22949, ' Near the gate ', ' Two lamps are out ', now() - p_age)
    from public.report_values v where v.slug = p_slug $$;

\set ana '00000000-0000-0000-0000-00000000000a'
\set bea '00000000-0000-0000-0000-00000000000b'
\set cat '00000000-0000-0000-0000-00000000000c'
\set mod '00000000-0000-0000-0000-00000000000d'
insert into auth.users values (:'ana'), (:'bea'), (:'cat'), (:'mod');
insert into public.moderators (user_id) values (:'mod');

-- Visitors who are not signed in
set role anon;
select test.ok((select count(*) from public.report_categories) = 6, 'visitors see the categories');
select test.ok((select count(*) from public.get_public_reports()) = 0, 'visitors can load public reports');
select test.fails('select * from public.reports', 'permission denied');
select test.fails('select * from public.report_confirmations', 'permission denied');
select test.fails('select test.submit()', 'permission denied');
select test.fails('select public.is_moderator()', 'permission denied');
select test.fails('select public.get_my_reports()', 'permission denied');
select test.fails('update public.report_categories set slug = slug', 'permission denied');

-- Ana submits
set role authenticated;
select test.login(:'ana');
select test.submit() as report \gset
select test.fails('select * from public.reports', 'permission denied');
select test.fails('select * from public.moderators', 'permission denied');
select test.fails('insert into public.moderators values (auth.uid())', 'permission denied');
select test.fails('select * from public.moderation_actions', 'permission denied');
select test.fails('insert into public.report_confirmations (report_id, user_id, response) values (gen_random_uuid(), auth.uid(), ''confirmed'')', 'permission denied');
select test.fails('select public.approximate_coordinate(1)', 'permission denied');
select test.ok((select moderation_status = 'pending' and comment = 'Two lamps are out' from public.get_my_reports()), 'a new report waits for review');
select test.ok((select count(*) from public.get_public_reports()) = 0, 'a pending report is not public');
select test.ok(not public.is_moderator(), 'Ana is not a moderator');
select test.fails(format('select public.moderate_report(%L, ''approve'')', :'report'), 'Moderator permission');
select test.fails('select public.get_moderation_queue()', 'Moderator permission');
select test.fails('select test.submit(''busy'', ''2 days'')', 'too old');
select test.fails('select test.submit(''busy'', ''-1 day'')', 'future');
select test.fails('select public.submit_report(c.id, v.id, 28, 77) from public.report_categories c, public.report_values v where c.slug = ''street_activity'' and v.slug = ''well_lit''', 'matching observation');
select test.fails('select public.submit_report(category_id, id, ''NaN'', 77) from public.report_values where slug = ''busy''', 'valid location');
select test.fails('select public.submit_report(category_id, id, null, 77) from public.report_values where slug = ''busy''', 'valid location');
select test.fails('select public.submit_report(category_id, id, 28, 77, null, repeat(''x'', 281)) from public.report_values where slug = ''busy''', 'comment');

-- A moderator approves
select test.login(:'mod');
select test.ok((select count(*) from public.get_moderation_queue('pending')) = 1, 'the moderator sees the queue');
select test.fails(format('select public.moderate_report(%L, ''hide'')', :'report'), 'Choose a reason');
select public.moderate_report(:'report', 'approve');
select test.fails(format('select public.moderate_report(%L, ''approve'')', :'report'), 'not available');
select test.ok((select new_status = 'approved' from public.get_report_moderation_history(:'report')), 'the decision is recorded');

-- What the public sees
set role anon;
select test.ok((select count(*) from public.get_public_reports()) = 1, 'an approved report is public');
select test.ok((select (latitude, longitude) = (28.613::float8, 77.229::float8) from public.get_public_reports()), 'the public point is the middle of its grid cell');
select test.ok((select observed_at = date_trunc('hour', observed_at) from public.get_public_reports()), 'the public time is cut to the hour');
reset role;
select test.ok((select public_latitude <> 28.61293 and public_longitude <> 77.22949 from public.reports), 'the exact point is not stored');
select test.ok(not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'reports' and column_name in ('latitude', 'longitude')), 'there is no exact location column');

-- Community responses
set role authenticated;
select test.login(:'ana');
select test.fails(format('select public.respond_to_report(%L, ''confirmed'')', :'report'), 'your own observation');
select test.login(:'bea');
select test.ok((select confirmation_count = 1 from public.respond_to_report(:'report', 'confirmed')), 'Bea confirms');
select test.ok((select confirmation_count = 1 from public.respond_to_report(:'report', 'confirmed')), 'confirming twice counts once');
select test.fails(format('select public.respond_to_report(%L, ''changed'')', :'report'), 'Please wait');
select test.login(:'cat');
select test.ok((select confirmation_count = 2 from public.respond_to_report(:'report', 'confirmed')), 'Cat confirms');
select test.ok((select verification_status = 'community_confirmed' from public.get_public_reports()), 'two confirmations verify it');
select test.ok((select count(*) from public.report_confirmations) = 1, 'people only see their own response');

-- Editing and withdrawing
select test.fails(format('select public.delete_own_report(%L)', :'report'), 'not found');
select test.fails(format('select public.update_own_report(%L, category_id, id, null, null, now()) from public.report_values where slug = ''busy''', :'report'), 'no longer be edited');
select test.login(:'ana');
select public.update_own_report(:'report', category_id, id, 'New label', 'New text', now()) from public.report_values where slug = 'busy';
select test.ok((select count(*) from public.get_public_reports()) = 0, 'an edited report returns to review');
select test.ok((select confirmation_count = 0 and verification_status = 'unverified' from public.get_my_reports()), 'an edit clears old confirmations');
select test.login(:'mod');
select public.moderate_report(:'report', 'approve');
select public.moderate_report(:'report', 'hide', 'inaccurate', 'Not there');
select test.ok((select count(*) from public.get_public_reports()) = 0, 'a hidden report is not public');
select public.moderate_report(:'report', 'restore');
select public.moderate_report(:'report', 'approve');
select test.login(:'ana');
select public.delete_own_report(:'report');
select test.ok((select count(*) from public.get_public_reports()) = 0, 'a withdrawn report is not public');

-- Spam limit, expiry and account deletion
select test.ok((select count(test.submit()) from generate_series(1, 9)) = 9, 'ten reports an hour are allowed');
select test.fails('select test.submit()', 'try again later');
reset role;
update public.reports set moderation_status = 'approved', expires_at = now() - interval '1 minute' where deleted_at is null;
select test.ok((select count(*) from public.get_public_reports()) = 0, 'expired reports are not public');
delete from auth.users where id = :'ana';
select test.ok((select count(*) from public.reports) = 0, 'deleting an account deletes its reports');
