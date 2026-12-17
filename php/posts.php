<?php
require "database.php";
$userId = requireUser();

// All post reads and interactions share the same privacy rules.
// Public profile posts are visible to any signed-in user.
// Friends-only posts require an accepted friendship (or ownership).
// Group posts also require current group membership.
function visiblePosts($condition, $parameters = [])
{
    global $userId;
    return query(
        "SELECT post_details.*, reactions.reaction_type AS my_reaction
         FROM post_details
         LEFT JOIN reactions ON reactions.post_id = post_details.id AND reactions.user_id = ?
         WHERE (post_details.user_id = ? OR
                (post_details.visibility = 'Public' OR EXISTS (
                    SELECT 1 FROM accepted_friends
                    WHERE user_id = ? AND friend_id = post_details.user_id
                )))
         AND (post_details.group_id IS NULL OR EXISTS (
             SELECT 1 FROM group_members
             WHERE group_id = post_details.group_id AND user_id = ?
         ))
         AND (" .
            $condition .
            ")
         ORDER BY post_details.created_at DESC, post_details.id DESC",
        array_merge([$userId, $userId, $userId, $userId], $parameters),
    )->fetchAll();
}

// An image must pass the same visibility check as its post.
if (isset($_GET["image"])) {
    $post =
        visiblePosts("post_details.id = ?", [(int) $_GET["image"]])[0] ?? null;
    if (!$post || !$post["image_path"]) {
        reject("Image not available.");
    }
    $path = __DIR__ . "/../" . $post["image_path"];
    if (!is_file($path)) {
        reject("Image not found.");
    }
    $image = getimagesize($path);
    header("Content-Type: " . $image["mime"]);
    header("Cache-Control: no-store");
    readfile($path);
    exit();
}

if ($action === "feed") {
    respond(
        visiblePosts(
            'post_details.group_id IS NULL AND (post_details.user_id = ? OR EXISTS (
            SELECT 1 FROM accepted_friends
            WHERE user_id = ? AND friend_id = post_details.user_id
         ))',
            [$userId, $userId],
        ),
    );
}
if ($action === "profile") {
    respond(
        visiblePosts(
            "post_details.group_id IS NULL AND post_details.user_id = ?",
            [(int) field("user_id")],
        ),
    );
}
if ($action === "group") {
    respond(
        visiblePosts("post_details.group_id = ?", [(int) field("group_id")]),
    );
}

if ($action === "create") {
    $content = field("content");
    $visibility = field("visibility");
    $groupId = field("group_id") === "" ? null : (int) field("group_id");
    if ($content === "" || !in_array($visibility, ["Public", "Friends Only"])) {
        reject("Write a post and choose visibility.");
    }
    if (
        $groupId !== null &&
        !query(
            "SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?",
            [$groupId, $userId],
        )->fetch()
    ) {
        reject("Join the group before posting.");
    }
    $image = uploadImage("image");
    query(
        'INSERT INTO posts (user_id, group_id, content, image_path, visibility)
         VALUES (?, ?, ?, ?, ?)',
        [$userId, $groupId, $content, $image, $visibility],
    );
    respond(true);
}

$postId = (int) field("post_id");
if ($action === "delete") {
    // Only the author may delete a post. Related comments/reactions cascade.
    if (
        !query("DELETE FROM posts WHERE id = ? AND user_id = ?", [
            $postId,
            $userId,
        ])->rowCount()
    ) {
        reject("Only the author can delete this post.");
    }
    respond(true);
}
$post = visiblePosts("post_details.id = ?", [$postId])[0] ?? null;
if (!$post) {
    reject("This post is not available.");
}

if ($action === "detail") {
    respond($post);
}

if ($action === "comments") {
    respond(
        query(
            'SELECT comments.*, users.full_name, users.username, users.photo_path
         FROM comments JOIN users ON users.id = comments.user_id
         WHERE comments.post_id = ? ORDER BY comments.created_at, comments.id',
            [$postId],
        )->fetchAll(),
    );
}
if ($action === "comment") {
    if (field("content") === "") {
        reject("Write a comment.");
    }
    query("INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)", [
        $postId,
        $userId,
        field("content"),
    ]);
} elseif ($action === "react") {
    $reaction = field("reaction");
    if (!in_array($reaction, ["Like", "Love", "Insightful"])) {
        reject("Choose a reaction.");
    }
    $current = query(
        "SELECT reaction_type FROM reactions WHERE post_id = ? AND user_id = ?",
        [$postId, $userId],
    )->fetchColumn();
    if ($current === $reaction) {
        query("DELETE FROM reactions WHERE post_id = ? AND user_id = ?", [
            $postId,
            $userId,
        ]);
    } else {
        // The composite PK ensures a user has only one reaction per post.
        query(
            'INSERT INTO reactions (post_id, user_id, reaction_type) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE reaction_type = ?',
            [$postId, $userId, $reaction, $reaction],
        );
    }
} else {
    reject("Unknown post action.");
}
respond(true);
