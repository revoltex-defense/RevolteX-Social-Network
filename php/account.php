<?php
require "database.php";

function getProfile($userId)
{
    return query(
        'SELECT id, username, email, full_name, bio, photo_path, join_date
         FROM users WHERE id = ?',
        [$userId],
    )->fetch();
}

if ($action === "session") {
    $userId = $_SESSION["user_id"] ?? null;
    respond($userId ? getProfile($userId) : null);
}
if ($action === "logout") {
    session_destroy();
    respond(true);
}
if ($action === "register") {
    $username = field("username");
    $email = field("email");
    $password = $_POST["password"] ?? "";
    if (
        $username === "" ||
        !filter_var($email, FILTER_VALIDATE_EMAIL) ||
        field("full_name") === "" ||
        strlen($password) < 6
    ) {
        reject("Complete your account details.");
    }
    query(
        'INSERT INTO users (username, email, full_name, password_hash, join_date)
         VALUES (?, ?, ?, ?, CURDATE())',
        [
            $username,
            $email,
            field("full_name"),
            password_hash($password, PASSWORD_DEFAULT),
        ],
    );
}
if ($action === "login" || $action === "register") {
    $user = query("SELECT id, password_hash FROM users WHERE email = ?", [
        field("email"),
    ])->fetch();
    if (
        !$user ||
        !password_verify($_POST["password"] ?? "", $user["password_hash"])
    ) {
        reject("Incorrect email or password.");
    }
    session_regenerate_id(true);
    $_SESSION["user_id"] = $user["id"];
    respond(getProfile($user["id"]));
}

$userId = requireUser();
if ($action === "update") {
    if (field("full_name") === "") {
        reject("Enter your full name.");
    }
    $photo = uploadImage("photo");
    query(
        'UPDATE users SET full_name = ?, bio = ?, photo_path = COALESCE(?, photo_path)
         WHERE id = ?',
        [field("full_name"), field("bio"), $photo, $userId],
    );
    respond(getProfile($userId));
}
if ($action === "profile") {
    $profile = query(
        'SELECT id, username, full_name, bio, photo_path, join_date,
             (SELECT COUNT(*) FROM accepted_friends WHERE user_id = users.id) AS friend_count
         FROM users WHERE id = ?',
        [(int) field("user_id")],
    )->fetch();
    if (!$profile) {
        reject("User not found.");
    }
    respond($profile);
}

reject("Unknown account action.");
