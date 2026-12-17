<?php
require "database.php";
$userId = requireUser();

if ($action === "list") {
    // Show other users with the relationship between them and the current user.
    $keyword = "%" . field("keyword") . "%";
    respond(
        query(
            "SELECT users.id, users.username, users.full_name, users.bio, users.photo_path,
                friendships.status, friendships.requested_by
         FROM users
         LEFT JOIN friendships
             ON friendships.user_one_id = LEAST(users.id, ?)
             AND friendships.user_two_id = GREATEST(users.id, ?)
         WHERE users.id != ? AND (users.username LIKE ? OR users.full_name LIKE ?)
         ORDER BY users.full_name",
            [$userId, $userId, $userId, $keyword, $keyword],
        )->fetchAll(),
    );
}

$otherId = (int) field("user_id");
if ($otherId === $userId || $otherId <= 0) {
    reject("Choose another user.");
}

// The smaller ID is always the first part of the composite primary key.
$firstId = min($userId, $otherId);
$secondId = max($userId, $otherId);
$pair = [$firstId, $secondId];

if ($action === "request") {
    $existing = query(
        "SELECT status FROM friendships WHERE user_one_id = ? AND user_two_id = ?",
        $pair,
    )->fetch();
    if (!$existing) {
        query("INSERT INTO friendships VALUES (?, ?, ?, ?)", [
            $firstId,
            $secondId,
            $userId,
            "Pending",
        ]);
    } elseif ($existing["status"] === "Declined") {
        query(
            "UPDATE friendships SET requested_by = ?, status = 'Pending'
             WHERE user_one_id = ? AND user_two_id = ? AND status = 'Declined'",
            [$userId, $firstId, $secondId],
        );
    } else {
        reject("A friendship or request already exists.");
    }
} elseif ($action === "accept" || $action === "decline") {
    $status = $action === "accept" ? "Accepted" : "Declined";
    $updated = query(
        "UPDATE friendships SET status = ?
         WHERE user_one_id = ? AND user_two_id = ?
           AND status = 'Pending' AND requested_by != ?",
        [$status, $firstId, $secondId, $userId],
    )->rowCount();
    if (!$updated) {
        reject("No incoming request found.");
    }
} elseif ($action === "remove") {
    query(
        "DELETE FROM friendships WHERE user_one_id = ? AND user_two_id = ?
         AND status = 'Accepted'",
        $pair,
    );
} else {
    reject("Unknown friendship action.");
}
respond(true);
