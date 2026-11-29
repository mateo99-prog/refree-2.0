-- The linked display must be signed in as the same RefFlow user.
-- The random session ID keeps independent analysis sessions apart.
create policy "Users receive their own video sessions"
  on realtime.messages for select to authenticated
  using (
    extension = 'broadcast'
    and split_part((select realtime.topic()), ':', 1) = 'ref-video'
    and split_part((select realtime.topic()), ':', 2) = (select auth.uid())::text
    and split_part((select realtime.topic()), ':', 3) ~ '^[0-9a-fA-F-]{36}$'
  );

create policy "Users send to their own video sessions"
  on realtime.messages for insert to authenticated
  with check (
    extension = 'broadcast'
    and split_part((select realtime.topic()), ':', 1) = 'ref-video'
    and split_part((select realtime.topic()), ':', 2) = (select auth.uid())::text
    and split_part((select realtime.topic()), ':', 3) ~ '^[0-9a-fA-F-]{36}$'
  );
