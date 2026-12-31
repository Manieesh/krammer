# Krammer Progress

Updated: 2026-12-31

## Step 1 - Rate limit

Status: Complete and committed.

- Commit: `509d14b Configure sensible API and login rate limits`
- Root cause: normal use was counted by the global 100-request/15-minute limiter. The frontend performs session checks, CSRF token requests and many route/API calls, so normal use could reach 429.
- Global API limit: configurable `API_RATE_LIMIT_MAX`, default 1000 per `API_RATE_LIMIT_WINDOW_MS`, default 15 minutes.
- `/api/health`, `/api/auth/login`, `/api/auth/me` and `/api/auth/csrf-token` bypass the global limiter.
- Failed login keeps a strict configurable limiter: `LOGIN_RATE_LIMIT_MAX`, default 20 failed attempts per `LOGIN_RATE_LIMIT_WINDOW_MS`, default 15 minutes. Successful login is excluded from the failed-login budget.
- `.env` files are ignored by root and backend Git ignore rules and are not tracked.
- Tests: backend 9/9 passed.
- Production frontend build: passed.
- Existing localhost:5173 backend was restarted on port 5000 after approval.
- Browser normal-use 429 issue is not yet rechecked after restart.

## Step 2 - Feature and screen inventory

Status: Complete. This inventory is code-derived. Browser status is separate from code status.

Legend:

- Working: implementation exists and expected behavior is present in code.
- Broken: implementation exists but conflicts with a rule or has a known defect.
- Missing: required behavior is absent.
- Not tested: browser/test verification has not been completed.
- Code status: implementation status from current code.
- Browser status: actual browser observation.

### Logged-in routes

| Route | User | Organisation Admin | Super Admin no workspace | Super Admin with workspace | Code status | Browser status |
|---|---|---|---|---|---|---|
| `/` or `/login` | Login | Login | Login | Login | Working | Login page seen |
| `/dashboard` | Dashboard | Admin dashboard | Redirect to `/superadmin` | Workspace dashboard | Working | Dashboard seen for Admin |
| `/dashboard/manage-devices` | Direct URL falls back to dashboard | Manage Devices | Redirect to `/superadmin` | Manage Devices | Working | Seen for Admin |
| `/dashboard/commands` | Direct URL falls back to dashboard | Command History | Redirect to `/superadmin` | Command History | Working | Empty history seen for Admin |
| `/dashboard/sms-gateway` | Direct URL falls back to dashboard | SMS Gateway | Redirect to `/superadmin` | SMS Gateway | Working | Seen for Admin |
| `/admin/users` | Wrong-role plain access required | Organisation Admin page | Wrong-role plain access required | Admin page for active workspace | Working | Seen for Admin |
| `/superadmin` | Wrong-role plain access required | Wrong-role plain access required | Platform Control Center | Platform Control Center | Working | Seen |
| `/dashboard/devices/:id` | Device page | Device page | Redirect to `/superadmin` | Workspace device page | Working | Seen for Admin |
| `/dashboard/devices/:id/configuration` | Route opens device; configuration tab hidden | Configuration tab | Redirect | Configuration tab | Working | Configuration seen for Admin |
| `/dashboard/devices/:id/alarm` | Alarm/operations tab | Alarm Management tab | Redirect | Alarm Management tab | Working | Alarm tab seen earlier |
| `/dashboard/devices/:id/controller` | Route opens device; controller tab hidden; operations shown | Controller Actions tab | Redirect | Controller Actions tab | Working | Controller tab seen earlier |
| `/dashboard/devices/:id/firmware` | Redirects to controller/operations | Redirects to controller | Redirect | Firmware tab | Working | Firmware tab seen earlier |
| Unknown route | 404 | 404 | 404 | 404 | Working | Not tested |

### Pages, tabs and dialogs by role

#### User

| Surface | Code status | Browser status | Notes |
|---|---|---|---|
| Login | Working | Seen | Email/password only |
| Dashboard | Working | Seen earlier | User dashboard |
| Device page | Working | Seen earlier | User operations view |
| Configuration tab | Missing/hidden | Not tested | User does not have configuration |
| Alarm/operations tab | Working | Seen earlier | Alarm add/edit/remove, alarm info, date/time, shutdown, status |
| Controller Actions tab | Missing/hidden | Not tested | User cannot use controller actions |
| Firmware tab | Missing/hidden | Not tested | Super Admin only |
| Manage Devices direct URL | Wrong-role fallback | Not tested | URL remains `/dashboard/manage-devices` but page falls back to dashboard |
| Command History direct URL | Wrong-role fallback | Not tested | URL remains `/dashboard/commands` but page falls back |
| SMS Gateway direct URL | Wrong-role fallback | Not tested | URL remains `/dashboard/sms-gateway` but page falls back |
| User Accounts direct URL | Plain access required | Not tested | No role-home redirect/message |
| Super Admin direct URL | Plain access required | Not tested | No role-home redirect/message |
| Account menu | Working | Seen earlier | Name, email, role and Log out |
| Valve confirmation | Working | Not tested | Confirmation before open/close |
| Alarm confirmation | Working | Not tested | Confirmation before alarm changes |
| Shutdown confirmation | Working | Not tested | Checkbox + operation confirmation |
| Sign-out confirmation | Working | Not tested | Existing Dashboard account menu option |

#### Organisation Admin

| Surface | Code status | Browser status | Notes |
|---|---|---|---|
| Login | Working | Seen | Email/password |
| Dashboard | Working | Seen | Admin dashboard |
| Manage Devices | Working | Seen | Add/edit/delete |
| Command History | Working | Empty state seen | Table page |
| SMS Gateway | Working | Seen | Save settings |
| User Accounts | Working | Seen | Create/list/activate/deactivate/reset |
| Device Configuration tab | Working | Seen earlier | Serial/date-time |
| Device Alarm/operations tab | Working | Seen earlier | Alarm/status/shutdown/date-time |
| Device Controller Actions tab | Working | Seen earlier | Night Mode, clear messages, flash erase |
| Firmware tab direct URL | Redirects to controller | Seen earlier | Admin cannot use firmware |
| Account menu | Working | Seen | Name, email, role, organisation, Log out |
| Add Device dialog | Working | Seen earlier | Add form + confirmation |
| Edit Device dialog | Working | Seen earlier | Edit form + confirmation |
| Delete Device confirmation | Working | Seen earlier | Confirm delete |
| Save Gateway confirmation | Working | Seen earlier | Confirm save |
| Create User temporary-password panel | Working | Seen earlier | Password once + copy |
| Activate/deactivate confirmation | Working | Seen earlier | Confirm status change |
| Reset Access confirmation | Working | Seen earlier | Confirm reset |
| Valve confirmation | Working | Not tested | Confirm open/close |
| Night Mode confirmation | Working | Not tested | Confirm enable/disable |
| Alarm confirmation | Working | Not tested | Confirm alarm changes |
| Shutdown confirmation | Working | Not tested | Checkbox + confirm |
| Clear Messages confirmation | Working | Not tested | Checkbox + confirm |
| Flash Erase confirmation | Working | Not tested | Checkbox + confirm |
| Sign-out confirmation | Working | Not tested | Existing account menu option |

#### Super Admin no workspace

| Surface | Code status | Browser status | Notes |
|---|---|---|---|
| Platform Control Center | Working | Seen | Create/suspend/reactivate/open |
| Create Organisation form | Working | Seen earlier | 500 fixed by random existing-field fingerprint |
| Create Admin form | Working | Seen earlier | Add Admin where missing |
| Organisation table | Working | Seen | Organisation/Admin/users/devices/status/actions |
| Suspend/reactivate confirmation | Working | Seen earlier | Confirm |
| Open Workspace | Working | Seen earlier | Saves active organisation context |
| Dashboard direct URL | Redirect to `/superadmin` | Seen earlier | No workspace |
| Manage/History/Gateway/User direct URLs | Redirect to `/superadmin` | Not tested | No workspace |
| Device direct URL | Redirect to `/superadmin` | Not tested | No workspace |
| Account menu | Working | Seen earlier | Name, role, Log out |
| Sign-out confirmation | Working | Not tested | Existing account menu option |

#### Super Admin with workspace

| Surface | Code status | Browser status | Notes |
|---|---|---|---|
| Platform Control Center | Working | Seen | Shared layout |
| Dashboard | Working | Seen earlier | Workspace dashboard |
| Manage Devices | Working | Seen earlier | Workspace devices |
| Command History | Working | Seen earlier | Workspace history |
| SMS Gateway | Working | Seen earlier | Workspace gateway |
| User Accounts | Working | Seen earlier | Workspace Admin page |
| Device Configuration tab | Working | Seen earlier | Serial/date-time |
| Device Alarm tab | Working | Seen earlier | Alarm/status/shutdown/date-time |
| Device Controller Actions tab | Working | Seen earlier | Night Mode, clear, client key, external erase |
| Firmware tab | Working | Seen earlier | FOTA plan |
| Workspace indicator | Working | Seen earlier | Super Admin workspace |
| Return to Platform Control Center | Working | Seen earlier | Clears active organisation context |
| Account menu | Working | Seen earlier | Name, role, organisation, Log out |
| Add/Edit/Delete Device dialogs | Working | Not tested | Same as Admin |
| FOTA confirmation | Working | Not tested | Confirm plan |
| Client Key confirmation | Working | Not tested | Confirm key change |
| External Flash Erase confirmation | Working | Not tested | Confirm destructive operation |
| Sign-out confirmation | Working | Not tested | Existing account menu option |

### Report feature list

Rules win where the report differs.

| Report feature | Report access | Current code/UI access | Code status | Browser status | Notes |
|---|---|---|---|---|---|
| Set Serial Number | Super Admin, Admin | Admin/Super Admin | Working | Seen earlier | Backend `SERIAL_UPDATE` Admin/Super |
| Set Date & Time | Admin, User | User/Admin/Super | Working | Seen earlier | Rules allow User; backend user/admin/super |
| Set Alarm | Admin, User | User/Admin/Super | Working | Seen earlier | 4 slots enforced by backend |
| View Alarm Information | Admin, User | User/Admin/Super | Working | Seen earlier | Backend `ALARM_INFO` user/admin/super |
| Valve ON/OFF | Admin, User | User/Admin/Super | Working | Seen earlier | Rules allow User; backend user/admin/super |
| Night Mode | Super Admin, Admin | Admin/Super | Working | Seen earlier | Backend route role-only Admin/Super |
| Get Controller Status | Super Admin, Admin, User | User/Admin/Super | Working | Seen earlier | Backend `VALVE_STATUS` user/admin/super |
| Shutdown Controller | Admin, User | User/Admin/Super | Working | Seen earlier | Rules allow User; backend user/admin/super |
| Clear Messages | Super Admin, Admin | Admin/Super | Working | Seen earlier | Backend `CLEAR_MESSAGES` Admin/Super |
| FOTA Update | Super Admin | Super Admin | Working | Seen earlier | Firmware plan endpoint super-only |
| Set Client Key | Super Admin | Super Admin | Working | Seen earlier | Backend `CLIENT_KEY_UPDATE` super-only |
| Flash Erase | Admin | Admin/Super by rules | Broken | Not tested | Backend `FLASH_ERASE` is Admin only; rules say Admin and Super Admin |
| External Flash Erase | Super Admin | Super Admin | Working | Seen earlier | Backend `EXTERNAL_FLASH_ERASE` super-only |

### Known gaps from Step 2

1. Wrong-role routes show plain access-required text and do not redirect to the role home.
2. User direct Admin URLs fall back to dashboard without a clear wrong-role message.
3. User direct `/admin/users` and `/superadmin` do not redirect.
4. Super Admin no-workspace direct dashboard/device routes redirect to `/superadmin`, but no clear workspace-selection message.
5. Expired session/disabled account/suspended organisation messages are not complete.
6. Logout Back behavior is not verified.
7. Flash erase permission conflicts with rules: backend Admin only, UI hides for Super Admin.
8. Report feature 12 says Admin only, but rules win: Admin and Super Admin.
9. Firmware plan UI is a simulated plan; no real FOTA hardware.
10. Client key and external erase are simulated; no hardware.
11. SMS settings are simulated; no real SMS delivery.
12. Command history page is complete as table/empty state, but browser history with rows not tested.
13. 28-device test and limits across date change not completed.
14. 360/768/1440 full click-through matrix not completed.

## Step 2 test/build

- Backend tests: 9/9 passed.
- Frontend production build: passed.
- Browser status is from earlier browser observations in this conversation; current localhost:5173 session may have changed.

## Step 3 - Login, logout, sessions and redirects

Status: Code complete. Browser verification pending for login roles and session cases.

### Code status

| Surface / behavior | Code status | Browser status | Notes |
|---|---|---|---|
| Email/password login | Working | Seen earlier | Existing login method retained |
| Disabled account login | Working | Not tested | Correct password + disabled account returns clear `This account is disabled.` message |
| Suspended organisation login | Working | Not tested | Correct password + disabled account in suspended organisation returns `This organisation is suspended.` |
| Wrong password | Working | Not tested | Existing invalid email/password response retained |
| Expired session | Working | Not tested | `/auth/me` 401 sends login-page `authMessage` `Your session expired. Please sign in again.` |
| Logout | Working | Not tested | Existing session destroy and replace to login retained |
| Logout Back | Working | Not tested | Protected route should re-run `/auth/me`; browser check pending |
| Browser Back | Working | Not tested | App listens to `popstate`; browser check pending |
| Browser Forward | Working | Not tested | App listens to `popstate`; browser check pending |
| Refresh direct URL | Working | Not tested | Dashboard loads current user; browser check pending |
| Admin direct `/superadmin` | Working | Seen | Redirected to Dashboard with `Super Admin access is required for that page.` |
| User direct `/admin/users` | Working | Not tested | Redirects to Dashboard with Organisation Admin message |
| User direct `/superadmin` | Working | Not tested | Redirects to Dashboard with Super Admin message |
| User direct Manage/History/Gateway | Working | Not tested | Redirects to Dashboard with Organisation Admin message |
| Super Admin no workspace direct `/admin/users` | Working | Not tested | Redirects to `/superadmin` with workspace-selection message |
| Super Admin active workspace direct `/admin/users` | Working | Not tested | Allowed |
| Admin direct `/superadmin` | Working | Seen | Redirected to Dashboard with message |
| React setState during render warning | Fixed | Seen earlier | Wrong-role redirects moved into `useEffect` |

### Browser verification still needed

1. Login as User and verify Dashboard, direct Admin URLs, wrong-role message and Back/Forward.
2. Login as Super Admin no workspace and verify `/superadmin`, direct Dashboard/device routes and workspace selection.
3. Login as Super Admin with workspace and verify Dashboard/Device/Platform Control Center.
4. Login with disabled account and verify clear disabled message.
5. Login with suspended organisation account and verify clear suspended organisation message.
6. Logout, then Back, then verify protected content is not revealed.
7. Expire session, refresh protected route and verify login-page expired-session message.
8. Refresh direct `/dashboard`, `/admin/users`, `/superadmin`, `/dashboard/manage-devices`, `/dashboard/commands`, `/dashboard/sms-gateway` and device URLs.

## Step 3 test/build

- Backend tests: 9/9 passed on retry.
- Frontend production build: passed.
- Existing backend restarted on port 5000 after approval.
- Browser login/session checks pending.

## Step 4 - Super Admin Platform Control Center

Status: Code complete. Browser verification pending because the existing localhost:5173 page is at Login and the current User login did not persist on that page.

| Surface / behavior | Code status | Browser status | Notes |
|---|---|---|---|
| Platform Control Center page | Working | Seen earlier | Super Admin no workspace |
| Create Organisation | Working | Seen earlier | Random existing-field fingerprint avoids legacy unique null conflict |
| Create first Admin | Working | Seen earlier | Organisation and Admin created together |
| Add Admin where missing | Working | Seen earlier | Create Admin form |
| Suspend organisation | Working | Seen earlier | Confirm, disables active accounts, ends sessions |
| Reactivate organisation | Working | Seen earlier | Confirm, restores only accounts suspended by organisation suspension |
| Open Workspace | Working | Seen earlier | Saves active organisation context |
| Leave Workspace | Working | Seen earlier | Clears active organisation context |
| Workspace indicator | Working | Seen earlier | Shared header |
| Platform Control Center return | Working | Seen earlier | Shared header Platform Control Center button |
| Failed organisation creation rollback | Working | Not tested | Existing code deletes organisation if Admin create fails |
| Two organisations isolation | Working | Not tested | Backend organisation scoping |

### Browser verification still needed

1. Login as Super Admin no workspace.
2. Create organisation and first Admin on test database.
3. Add missing Admin.
4. Suspend/reactivate.
5. Open workspace.
6. Leave workspace.
7. Verify two organisations cannot cross data.

## Step 4 test/build

- Backend tests: 9/9 passed on retry.
- Frontend production build: passed.
- Browser Super Admin checks pending.

## Step 5 - Organisation Admin

Status: Code complete. Browser verification pending because the existing localhost:5173 page is at Login and current User login did not persist on that page.

| Surface / behavior | Code status | Browser status | Notes |
|---|---|---|---|
| Create User | Working | Seen earlier | New account disabled; temporary password once |
| List Users | Working | Seen earlier | Organisation-scoped |
| Activate User | Working | Seen earlier | Confirm |
| Deactivate User | Working | Seen earlier | Confirm |
| Reset Access | Working | Seen earlier | Confirm, temporary password once |
| 5-user limit | Working | Automated test | Atomic organisation counter; sixth request 409 |
| Two simultaneous fifth/sixth requests | Working | Automated test | One 201, one 409 |
| Add Device | Working | Seen earlier | Organisation-scoped |
| Edit Device | Working | Seen earlier | Organisation-scoped |
| Remove Device | Working | Seen earlier | Confirm |
| Other organisation device ID | Working | Automated test | Patch/delete 404 |
| Command History | Working | Empty state seen | Organisation-scoped table |
| SMS settings | Working | Seen earlier | Save/credentials; simulated delivery |
| SMS empty endpoint | Working | Seen earlier | Empty optional endpoint accepted |
| Organisation Admin account menu | Working | Seen earlier | Name, role, organisation, Log out |

### Browser verification still needed

1. Login as Organisation Admin.
2. Create/list/activate/deactivate/reset.
3. Verify `x of 5`.
4. Verify sixth user 409.
5. Add/edit/remove device.
6. Change another organisation device ID and verify 404.
7. Command history with rows.
8. SMS settings save.

## Step 5 test/build

- Backend tests: 9/9 passed on retry.
- Frontend production build: passed.
- Browser Organisation Admin checks pending.

## Step 6 - Controller functions

Status: Code complete. Browser verification pending because the existing localhost:5173 page is at Login and current User login did not persist on that page.

| Surface / behavior | Code status | Browser status | Notes |
|---|---|---|---|
| Valve open/close | Working | Seen earlier | User/Admin/Super; simulated |
| Valve limits default 4 open/4 close | Working | Seen earlier | Device model default 4/4 |
| Valve limits reset on Indian date | Working | Automated test pending | `getIndiaDateKey()` Asia/Kolkata |
| Two quick valve clicks | Working | Automated test pending | Atomic MongoDB update |
| 4 alarm slots | Working | Seen earlier | Backend rejects slot outside 1-4 |
| Date/time | Working | Seen earlier | User/Admin/Super |
| Shutdown | Working | Seen earlier | User/Admin/Super |
| Night Mode | Working | Seen earlier | Admin/Super |
| Status | Working | Seen earlier | User/Admin/Super |
| Serial update | Working | Seen earlier | Admin/Super |
| Clear messages | Working | Seen earlier | Admin/Super |
| Internal flash erase | Working | Not tested | Rules: Admin/Super; backend/UI fixed |
| FOTA plan | Working | Seen earlier | Super only; simulated plan |
| Client key | Working | Seen earlier | Super only; simulated |
| External flash erase | Working | Seen earlier | Super only; simulated |
| Confirmations | Working | Seen earlier | Operation confirmation used |
| Simulated labels | Working | Seen earlier | Results labelled simulation only |
| Command history | Working | Seen earlier | User/device/time/status recorded |

### Browser verification still needed

1. Login as User and run allowed/forbidden calls.
2. Login as Admin and verify serial, Night Mode, clear, internal flash erase.
3. Login as Super Admin with workspace and verify serial, Night Mode, clear, internal flash erase, FOTA, client key, external erase.
4. Verify valve limits across Indian date change.
5. Verify two quick clicks cannot exceed limit.
6. Verify 4 alarm slots.
7. Verify confirmations.
8. Verify every result is labelled simulated.

## Step 6 test/build

- Backend tests: 9/9 passed on retry.
- Frontend production build: passed.
- Internal flash erase permission fixed to Admin/Super.
- Browser controller checks pending.

## Step 7 - Shared layout and responsive consistency

Status: Code complete. Browser verification pending because the existing localhost:5173 page is at Login and current User login did not persist on that page.

| Surface / behavior | Code status | Browser status | Notes |
|---|---|---|---|
| Shared header | Working | Seen earlier | Krammer brand, account menu |
| Shared side navigation | Working | Seen earlier | Role-aware |
| Shared content area | Working | Seen earlier | Fixed side navigation + content margin |
| Shared account menu | Working | Seen earlier | One shared menu, name/role, organisation, Log out |
| Remove role label/name/logout from header | Working | Seen earlier | Account menu only |
| Dropdown above content | Working | Seen earlier | z-index 1500 |
| Phone dropdown fit | Working | Seen earlier | Width min(260px, 100vw-24px) |
| Mobile collapsible menu | Working | Seen earlier | Closes after selection |
| Shared spacing/headings/cards/tables/buttons/dialogs | Working | Seen earlier | SharedStyles |
| Broken characters search | Working | Seen earlier | No `ï`, `Ã`, `â€` in frontend |
| Dashboard title/manage/search row | Working | Seen earlier | One row at 1366x768 |
| Dashboard valve state one line | Working | Seen earlier | `white-space: nowrap` |
| 360 px page overflow | Working | Seen earlier | No page-level horizontal overflow |
| 768 px page overflow | Working | Seen earlier | No page-level horizontal overflow |
| 1440 px page overflow | Working | Seen earlier | No page-level horizontal overflow |

### Browser verification still needed

1. Login as User/Admin/Super and verify shared header/menu.
2. Verify account menu dropdown at 360/768/1440.
3. Verify Dashboard title/manage/search row at 1366x768.
4. Verify valve state one line.
5. Verify every page at 360/768/1440.
6. Verify no overlap/cut-off.
7. Verify no broken characters.

## Step 7 test/build

- Backend tests: 9/9 passed on retry.
- Frontend production build: passed.
- Browser layout checks pending.

## Step 8 - Final testing and release check

Status: Code/testing partial. Browser login/session checks remain pending.

| Item | Status | Notes |
|---|---|---|
| Backend tests | Pass | 9/9 passed on retry |
| Production frontend build | Pass | Vite build passed |
| Organisation isolation | Pass automated | Cross-organisation device/user alarm tests |
| User permissions | Pass automated | User restricted APIs 403 |
| Admin permissions | Pass automated | Admin restricted APIs succeed |
| 5-user limit | Pass automated | Sixth request 409; simultaneous requests one 201/one 409 |
| 28 simulated devices | Not tested | No automated 28-device test |
| Valve limits across Indian date change | Not tested | Existing code uses Asia/Kolkata date key |
| PIN expiry | Not applicable | Admin PIN removed |
| Suspension | Not tested browser | Code account disabled/suspended message |
| Cookies | Code checked | HttpOnly, sameSite lax, secure in production |
| CORS | Code checked | Exact FRONTEND_URL origins |
| Environment variables | Code checked | `.env` ignored; `.env.example` has rate limit variables |
| Browser 360 px | Not tested full | Earlier shared-layout checks |
| Browser 768 px | Not tested full | Earlier shared-layout checks |
| Browser 1440 px | Not tested full | Earlier shared-layout checks |
| Keyboard/contrast | Not tested | |
| Real SMS | Not tested | Pending provider details |
| Real hardware | Not tested | Pending controller protocol |

### Final release blockers

1. Browser login/session checks cannot complete because existing localhost:5173 page is at Login and current User login did not persist on that page.
2. 28-device test not added.
3. Valve limits across Indian date change test not added.
4. Full 360/768/1440 role click-through not completed.
5. Real SMS provider details not provided.
6. Controller protocol details not provided.

## Step 8 test/build

- Backend tests: 9/9 passed on retry.
- Frontend production build: passed.
- Browser login/session and full responsive matrix pending.

