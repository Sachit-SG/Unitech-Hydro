-- Runtime grants only. The dedicated hydro_app role must already exist without
-- superuser/role-creation/database-creation rights or privileged memberships.
-- Apply after additive schema migrations, using the appropriate table owner.
-- Does not create a role, set a password, or change an existing login.
grant usage on schema public to hydro_app;
grant select, insert, update, delete on posts, gallery_images, popup_images to hydro_app;
grant select, insert, update on rate_limit_buckets to hydro_app;
grant select, insert on gallery_hidden_images to hydro_app;
grant select on shareholder_submissions to hydro_app;
grant insert (id, name, address, contact, public_consent, private_details,
  identity_fingerprint, submission_fingerprint) on shareholder_submissions to hydro_app;
grant update (id, status, reviewed_at) on shareholder_submissions to hydro_app;
grant insert (submission_id, from_status, to_status, actor, register_entry_id)
  on shareholder_review_events to hydro_app;
grant select (submission_id) on shareholder_review_events to hydro_app;
grant usage on sequence shareholder_review_events_id_seq to hydro_app;
grant select (id, source_serial, name, public_name, linked_submission_id)
  on shareholder_register_entries to hydro_app;
grant update (linked_submission_id) on shareholder_register_entries to hydro_app;
