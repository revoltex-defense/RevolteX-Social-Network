<?php
session_start();
header("Content-Type: application/json; charset=utf-8");

function respond($data)
{
    echo json_encode($data);
    exit();
}
function reject($message)
{
    http_response_code(400);
    respond(["error" => $message]);
}

// Common errors are displayed in the page, not as PHP error messages.
set_exception_handler(function ($error) {
    global $database;
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }
    error_log($error->getMessage());
    reject(
        $error->getCode() == 23000
            ? "Duplicate or invalid record."
            : "Could not complete the request. Check the database setup.",
    );
});

$database = new PDO(
    "mysql:host=127.0.0.1;dbname=revoltex;charset=utf8mb4",
    "root",
    "",
    [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ],
);

// Every query with user input uses placeholders.
function query($sql, $parameters = [])
{
    global $database;
    $statement = $database->prepare($sql);
    $statement->execute($parameters);
    return $statement;
}
function field($name)
{
    return trim($_POST[$name] ?? "");
}
function requireUser()
{
    if (empty($_SESSION["user_id"])) {
        reject("Please sign in.");
    }
    return (int) $_SESSION["user_id"];
}

// Save optional image attachments and return their relative path.
function uploadImage($fieldName)
{
    $file = $_FILES[$fieldName] ?? null;
    if (!$file || $file["error"] === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    if ($file["error"] !== UPLOAD_ERR_OK || $file["size"] > 2 * 1024 * 1024) {
        reject("Choose an image up to 2 MB.");
    }
    $image = getimagesize($file["tmp_name"]);
    $extensions = [
        IMAGETYPE_JPEG => "jpg",
        IMAGETYPE_PNG => "png",
        IMAGETYPE_WEBP => "webp",
    ];
    if (!$image || !isset($extensions[$image[2]])) {
        reject("Use a JPG, PNG or WebP image.");
    }
    $folder = $fieldName === "image" ? "uploads/post-images/" : "uploads/";
    $path = $folder . bin2hex(random_bytes(12)) . "." . $extensions[$image[2]];
    if (!move_uploaded_file($file["tmp_name"], __DIR__ . "/../" . $path)) {
        reject("Could not save image.");
    }
    return $path;
}

$action = field("action");
