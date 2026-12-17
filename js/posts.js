// Posts, reactions, comments and the shared post composer.
function renderComposer(containerId, groupId = null) {
    const form = clone("composer-template");
    setAvatar(form.querySelector(".composer-avatar"), currentUser);
    handleForm(form, async (values) => {
        if (groupId !== null) values.set("group_id", groupId);
        await api("posts", "create", values);
        form.reset();
        await loadPosts();
        notify("Post published.");
    });
    byId(containerId).replaceChildren(form);
}

async function loadPosts() {
    let action = currentPage;
    let containerId = currentPage + "-posts";
    let parameters = {};
    if (currentPage === "profile") parameters.user_id = selectedProfileId;
    if (currentPage === "group") parameters.group_id = selectedGroupId;
    if (!["feed", "profile", "group"].includes(currentPage)) return;
    const posts = await api("posts", action, parameters);
    const container = byId(containerId);
    container.replaceChildren();
    for (const post of posts) container.append(createPostCard(post));
    if (!posts.length) container.append(emptyMessage("No posts to show yet."));
}

function updatePostCounts(card, post) {
    card.querySelector(".reaction-count").textContent =
        post.reaction_count +
        (post.reaction_count == 1 ? " reaction" : " reactions");
    card.querySelector(".comment-count").textContent =
        post.comment_count +
        (post.comment_count == 1 ? " comment" : " comments");
    card.querySelectorAll("[data-reaction]").forEach((button) => {
        const active = button.dataset.reaction === post.my_reaction;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", active);
    });
}

// Read the post again after a change so the counts always come from MySQL.
async function refreshCard(card, post) {
    const updated = await api("posts", "detail", { post_id: post.id });
    updatePostCounts(card, updated);
}

function createPostCard(post) {
    const card = clone("post-template");
    setAvatar(card.querySelector(".post-avatar"), post);
    card.querySelector(".post-author").textContent = post.full_name;
    card.querySelector(".post-username").textContent = "@" + post.username;
    card.querySelector(".post-date").textContent = displayDate(post.created_at);
    card.querySelector(".privacy-tag").textContent = post.visibility;
    card.querySelector(".post-content").textContent = post.content;
    if (post.image_path) {
        const image = card.querySelector(".post-image");
        image.src = "php/posts.php?image=" + post.id;
        image.hidden = false;
    }
    card.querySelector(".author-button").addEventListener(
        "click",
        safely(() => showPage("profile", post.user_id)),
    );
    const deleteButton = card.querySelector(".delete-post");
    deleteButton.hidden = Number(post.user_id) !== Number(currentUser.id);
    deleteButton.addEventListener(
        "click",
        safely(async () => {
            if (!confirm("Delete this post and its comments and reactions?"))
                return;
            await api("posts", "delete", { post_id: post.id });
            await loadPosts();
            notify("Post deleted.");
        }),
    );
    updatePostCounts(card, post);
    card.querySelectorAll("[data-reaction]").forEach((button) => {
        button.addEventListener(
            "click",
            safely(async () => {
                await api("posts", "react", {
                    post_id: post.id,
                    reaction: button.dataset.reaction,
                });
                await refreshCard(card, post);
            }),
        );
    });
    const toggleComments = safely(async () => {
        const section = card.querySelector(".comments-section");
        section.hidden = !section.hidden;
        if (!section.hidden) await loadComments(card, post.id);
    });
    card.querySelector(".comments-toggle").addEventListener(
        "click",
        toggleComments,
    );
    card.querySelector(".comment-count").addEventListener(
        "click",
        toggleComments,
    );
    const form = card.querySelector(".comment-form");
    handleForm(form, async (values) => {
        values.set("post_id", post.id);
        await api("posts", "comment", values);
        form.reset();
        await loadComments(card, post.id);
        await refreshCard(card, post);
    });
    return card;
}

async function loadComments(card, postId) {
    const comments = await api("posts", "comments", { post_id: postId });
    const list = card.querySelector(".comments-list");
    list.replaceChildren();
    for (const comment of comments) {
        const item = clone("comment-template");
        setAvatar(item.querySelector(".comment-avatar"), comment);
        item.querySelector(".comment-author").textContent = comment.full_name;
        item.querySelector(".comment-content").textContent = comment.content;
        item.querySelector(".comment-date").textContent = displayDate(
            comment.created_at,
        );
        list.append(item);
    }
    if (!comments.length) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.textContent = "No comments yet.";
        list.append(empty);
    }
}
