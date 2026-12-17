# RevolteX

A lightweight social network for the ANU Database Systems bonus project. The frontend uses one HTML file, CSS and vanilla JavaScript. The backend is PHP with a MySQL/MariaDB database.

## Run locally with XAMPP

1. Extract the archive and place the RevolteX folder inside `C:\xampp\htdocs\`.
2. Start Apache and MySQL in XAMPP.
3. Go to http://localhost/phpmyadmin/ and import `sql/setup.sql` from the project. Import it once into a fresh database.
4. Open http://localhost/RevolteX/ in your browser.
5. If your MySQL username, password or port is different, adjust the PDO connection in `php/database.php`.
6. Make sure the uploads folder and its post-images subfolder are writable by PHP. Keep their .htaccess files for Apache.

## Demo accounts

All demo accounts use the password **Revolte123**.

| Username | Email |
|---|---|
| revo | revo@revoltex.test |
| sara | sara@revoltex.test |
| omar | omar@revoltex.test |
| maya | maya@revoltex.test |
| youssef | youssef@revoltex.test |
| lina | lina@revoltex.test |

The data is fictional. The database includes 6 users, 7 friendship records, 10 posts, 6 comments, 10 reactions, 3 groups and 8 memberships. One post includes a sample image. Dates are relative to import time.

## Where to find everything

| File | What it does |
|---|---|
| index.html | All screens, forms and card templates |
| css/style.css | Midnight Blue theme and responsive layout |
| js/app.js | Common API requests, account, navigation and profile |
| js/posts.js | Create and render posts, reactions and comments |
| js/connections.js | People search, requests and groups |
| php/database.php | Database connection, prepared statements, session and image upload helper |
| php/account.php | Registration, sign in, sign out and profile |
| php/friends.php | Search people, request, accept, decline and remove |
| php/posts.php | Feed query, privacy, comments, reactions, post creation/deletion and image delivery |
| php/groups.php | Create/join/leave/delete groups |
| sql/setup.sql | DDL, constraints, views and demo records |
| uploads/ | Profile photos and post images, including Apache access rules |
| screenshots/ | Actual application screenshots for the later report |

## Database decisions to understand for the discussion

- **users**. Email and username are individually unique. A password is stored as a hash.
- **friendships**. A recursive M:N relationship. The smaller user ID is stored first, so the same pair cannot appear twice. requested_by records the sender. A CHECK ensures the sender belongs to the pair. Only the receiver can accept or decline.
- **posts**. One user can write many posts. Each post belongs to exactly one user and optionally one group. The visibility is Public or Friends Only.
- **comments**. Each comment belongs to one post and one user. A post can have zero or many comments.
- **reactions**. The composite primary key (post_id, user_id) makes it impossible for a user to have two reactions on one post. Clicking the same reaction removes it. Choosing another updates the type.
- **social_groups** and **group_members**. Users can join multiple groups, and each group can have many members. The creator receives Admin; other users receive Member. The admin can delete the group. Members can leave. Existing group posts are retained when a member leaves.
- **accepted_friends view**. Returns accepted friendships in both directions.
- **post_details view**. Joins posts and authors and separately groups comments and reactions with COUNT and GROUP BY. The separate aggregate queries prevent incorrect multiplied counts.

No totals or duplicated author information are stored in the posts table. They are calculated from relationships when requested. Deleting a post cascades to comments and reactions. Memberships cascade when a group is deleted, and groups also cascade to their posts. The user foreign key in group_members uses RESTRICT to preserve membership/administration.

## How the screens work

- **Newsfeed:** chronological personal posts from the current user and accepted friends. The feed excludes non-friends and group posts. Group posts have their own group feed.
- **Profile:** a signed-in user can browse public posts of other profiles. Friends Only posts can be seen by the author or accepted friends. Users can maintain their own name, bio and photo; join date is preserved.
- **Connections:** search by name or username, send requests, accept or decline incoming requests, or remove a friendship. Declined requests may be sent again.
- **Groups:** all groups can be discovered, but the feed and its interactions require membership. Public group posts are available to all group members, and Friends Only group posts additionally require an accepted friendship with the author or ownership.
- **Comments and reactions:** the same privacy rules are checked before reading or changing these data. Post images are served through PHP with that visibility check and the private folder is blocked by Apache.

## Suggested live demo

1. Sign in as Revo. The feed shows his own posts and posts from Sara and Omar, including Omar's Friends Only post. Maya has a pending friend request.
2. Open Connections → Incoming. Accept Maya. Refresh the feed to see her posts. Sign in as another user or remove the friendship to see the privacy rule.
3. Publish a post, optionally attach a PNG/JPG/WebP file (up to 2 MB), and select a visibility. React, change the reaction, toggle it off, and add a comment.
4. Open My profile and update the bio and upload a photo.
5. Open Groups. Create a group, publish in its feed, join a different group and leave it. A group admin may delete the group instead of leaving.
6. Register a new account and try a duplicate username/email.

