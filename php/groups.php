<?php
require "database.php";
$userId = requireUser();

if ($action === "list") {
    respond(
        query(
            'SELECT social_groups.*, memberships.role,
                (SELECT COUNT(*) FROM group_members WHERE group_id = social_groups.id) AS member_count
         FROM social_groups
         LEFT JOIN group_members AS memberships
           ON memberships.group_id = social_groups.id AND memberships.user_id = ?
         ORDER BY social_groups.name',
            [$userId],
        )->fetchAll(),
    );
}
if ($action === "create") {
    if (field("name") === "" || field("description") === "") {
        reject("Enter a name and description.");
    }
    $database->beginTransaction();
    query("INSERT INTO social_groups (name, description) VALUES (?, ?)", [
        field("name"),
        field("description"),
    ]);
    $groupId = $database->lastInsertId();
    query("INSERT INTO group_members VALUES (?, ?, 'Admin')", [
        $groupId,
        $userId,
    ]);
    $database->commit();
    respond(["id" => $groupId]);
}

$groupId = (int) field("group_id");
$role = query(
    "SELECT role FROM group_members WHERE group_id = ? AND user_id = ?",
    [$groupId, $userId],
)->fetchColumn();

if ($action === "join") {
    query("INSERT INTO group_members VALUES (?, ?, 'Member')", [
        $groupId,
        $userId,
    ]);
} elseif ($action === "leave") {
    if ($role === "Admin") {
        reject("A group admin can delete the group instead.");
    }
    query("DELETE FROM group_members WHERE group_id = ? AND user_id = ?", [
        $groupId,
        $userId,
    ]);
} elseif ($action === "delete") {
    if ($role !== "Admin") {
        reject("Only the group admin can delete it.");
    }
    query("DELETE FROM social_groups WHERE id = ?", [$groupId]);
} else {
    reject("Unknown group action.");
}

respond(true);
