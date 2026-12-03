-- A test book shows a "Test data" banner on every page.
alter table book add column is_test boolean not null default false;
update book set is_test = true where id = '00000000-0000-0000-0000-00000000b002';
