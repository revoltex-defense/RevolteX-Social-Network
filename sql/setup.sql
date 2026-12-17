CREATE DATABASE IF NOT EXISTS revoltex CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE revoltex;

-- 1. Accounts
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(30) NOT NULL UNIQUE,
    email VARCHAR(120) NOT NULL UNIQUE,
    full_name VARCHAR(80) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    bio VARCHAR(250) NOT NULL DEFAULT '',
    photo_path VARCHAR(255),
    join_date DATE NOT NULL,
    CHECK (CHAR_LENGTH(TRIM(username)) > 0),
    CHECK (CHAR_LENGTH(TRIM(email)) > 0),
    CHECK (CHAR_LENGTH(TRIM(full_name)) > 0)
);

-- 2. One row per friendship, regardless of who sent the request.
CREATE TABLE friendships (
    user_one_id INT NOT NULL,
    user_two_id INT NOT NULL,
    requested_by INT NOT NULL,
    status ENUM('Pending', 'Accepted', 'Declined') NOT NULL DEFAULT 'Pending',
    PRIMARY KEY (user_one_id, user_two_id),
    CHECK (user_one_id < user_two_id),
    CHECK (requested_by = user_one_id OR requested_by = user_two_id),
    FOREIGN KEY (user_one_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (user_two_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. Groups and their members
CREATE TABLE social_groups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE,
    description VARCHAR(250) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (CHAR_LENGTH(TRIM(name)) > 0),
    CHECK (CHAR_LENGTH(TRIM(description)) > 0)
);

CREATE TABLE group_members (
    group_id INT NOT NULL,
    user_id INT NOT NULL,
    role ENUM('Admin', 'Member') NOT NULL DEFAULT 'Member',
    PRIMARY KEY (group_id, user_id),
    FOREIGN KEY (group_id) REFERENCES social_groups(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
);

-- 4. Posts
CREATE TABLE posts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    group_id INT NULL,
    content VARCHAR(2000) NOT NULL,
    image_path VARCHAR(255),
    visibility ENUM('Public', 'Friends Only') NOT NULL DEFAULT 'Public',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (CHAR_LENGTH(TRIM(content)) > 0),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (group_id) REFERENCES social_groups(id) ON DELETE CASCADE,
    INDEX (user_id, created_at),
    INDEX (group_id, created_at)
);

-- 5. Comments and reactions
CREATE TABLE comments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    post_id INT NOT NULL,
    user_id INT NOT NULL,
    content VARCHAR(500) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (CHAR_LENGTH(TRIM(content)) > 0),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE reactions (
    post_id INT NOT NULL,
    user_id INT NOT NULL,
    reaction_type ENUM('Like', 'Love', 'Insightful') NOT NULL,
    PRIMARY KEY (post_id, user_id),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Accepted friendships work in both directions.
CREATE VIEW accepted_friends AS
SELECT user_one_id AS user_id, user_two_id AS friend_id
FROM friendships WHERE status = 'Accepted'
UNION ALL
SELECT user_two_id AS user_id, user_one_id AS friend_id
FROM friendships WHERE status = 'Accepted';

-- Separate grouped counts avoid multiplying comments by reactions.
CREATE VIEW post_details AS
SELECT posts.*, users.username, users.full_name, users.photo_path,
       social_groups.name AS group_name,
       COALESCE(comment_counts.total, 0) AS comment_count,
       COALESCE(reaction_counts.total, 0) AS reaction_count
FROM posts
JOIN users ON posts.user_id = users.id
LEFT JOIN social_groups ON posts.group_id = social_groups.id
LEFT JOIN (
    SELECT post_id, COUNT(*) AS total FROM comments GROUP BY post_id
) AS comment_counts ON posts.id = comment_counts.post_id
LEFT JOIN (
    SELECT post_id, COUNT(*) AS total FROM reactions GROUP BY post_id
) AS reaction_counts ON posts.id = reaction_counts.post_id;

-- Fictional demo accounts. All passwords are Revolte123 (bcrypt hash).
SET @demo_hash = '$2y$12$zIMtYKBcL88BwTYFNbaaMuQsuBuKJKS2qRciVyooXmN/5nSKKi6va';
INSERT INTO users (id, username, email, full_name, password_hash, bio, join_date) VALUES
(1, 'revoltex', 'revo@revoltex.test', 'RevolteX', @demo_hash, 'Cybersecurity student | ANU | Building things on the web.', CURDATE() - INTERVAL 90 DAY),
(2, 'sara', 'sara@revoltex.test', 'Sara Hassan', @demo_hash, 'Computer science student and design enthusiast.', CURDATE() - INTERVAL 80 DAY),
(3, 'omar', 'omar@revoltex.test', 'Omar Khaled', @demo_hash, 'Interested in Java, algorithms and startups.', CURDATE() - INTERVAL 70 DAY),
(4, 'maya', 'maya@revoltex.test', 'Maya Ali', @demo_hash, 'Photography and creative coding.', CURDATE() - INTERVAL 60 DAY),
(5, 'youssef', 'youssef@revoltex.test', 'Youssef Samir', @demo_hash, 'Learning full-stack development.', CURDATE() - INTERVAL 50 DAY),
(6, 'lina', 'lina@revoltex.test', 'Lina Mostafa', @demo_hash, 'Design, coffee and making the web better.', CURDATE() - INTERVAL 40 DAY);

INSERT INTO friendships VALUES
(1, 2, 1, 'Accepted'),
(1, 3, 3, 'Accepted'),
(1, 4, 4, 'Pending'),
(1, 5, 1, 'Pending'),
(2, 3, 2, 'Accepted'),
(2, 4, 2, 'Accepted'),
(3, 6, 6, 'Declined');

INSERT INTO social_groups (id, name, description) VALUES
(1, 'Cybersecurity Club', 'A place to discuss security, share ideas and study together.'),
(2, 'ANU Developers', 'Web development, Java and database projects.'),
(3, 'Creative Collective', 'Share designs, photos and creative ideas.');

INSERT INTO group_members VALUES
(1, 1, 'Admin'), (1, 2, 'Member'), (1, 3, 'Member'),
(2, 3, 'Admin'), (2, 1, 'Member'), (2, 5, 'Member'),
(3, 4, 'Admin'), (3, 6, 'Member');

INSERT INTO posts (id, user_id, group_id, content, visibility, created_at) VALUES
(1, 2, NULL, 'Finally finished our database ERD! The relationships are starting to make much more sense. Anyone else working on the final project?', 'Public', NOW() - INTERVAL 40 MINUTE),
(2, 3, NULL, 'Small win today: implemented a stack and queue from scratch in Java. Next up, trees!', 'Friends Only', NOW() - INTERVAL 2 HOUR),
(3, 1, NULL, 'Working on a new full-stack project with PHP and MySQL. Excited to put everything from our database course into practice.', 'Public', NOW() - INTERVAL 4 HOUR),
(4, 4, NULL, 'A beautiful afternoon in Alexandria. Taking a break before finals.', 'Public', NOW() - INTERVAL 8 HOUR),
(5, 4, NULL, 'Only sharing this study update with my friends.', 'Friends Only', NOW() - INTERVAL 9 HOUR),
(6, 2, 1, 'What are your best resources for learning threat modeling?', 'Public', NOW() - INTERVAL 1 HOUR),
(7, 3, 2, 'Let us share our favorite SQL JOIN examples here.', 'Public', NOW() - INTERVAL 3 HOUR),
(8, 4, 3, 'Welcome to the Creative Collective!', 'Public', NOW() - INTERVAL 1 DAY),
(9, 5, NULL, 'Just published my first portfolio website.', 'Public', NOW() - INTERVAL 2 DAY),
(10, 1, 1, 'Welcome to the club! Share security questions and useful ideas here.', 'Public', NOW() - INTERVAL 1 DAY);

UPDATE posts SET image_path = 'uploads/post-images/study-note.png' WHERE id = 1;

INSERT INTO comments (post_id, user_id, content, created_at) VALUES
(1, 1, 'Same here! The ERD is the most important part.', NOW() - INTERVAL 20 MINUTE),
(1, 3, 'Good luck with your project!', NOW() - INTERVAL 10 MINUTE),
(2, 1, 'Keep going, trees are fun.', NOW() - INTERVAL 1 HOUR),
(3, 2, 'Looking forward to seeing it.', NOW() - INTERVAL 2 HOUR),
(6, 3, 'Start with the STRIDE categories.', NOW() - INTERVAL 30 MINUTE),
(7, 1, 'INNER JOIN and LEFT JOIN are a good starting point.', NOW() - INTERVAL 1 HOUR);

INSERT INTO reactions VALUES
(1, 1, 'Like'), (1, 3, 'Love'), (1, 4, 'Insightful'),
(2, 1, 'Insightful'), (2, 2, 'Like'), (3, 2, 'Love'),
(3, 3, 'Like'), (4, 2, 'Love'), (6, 1, 'Insightful'), (7, 1, 'Like');
