// Friendships, people search, group membership and sidebar summaries.
let people = [];
let groups = [];
let peopleFilter = "all";

function isIncoming(person) {
    return (
        person.status === "Pending" &&
        Number(person.requested_by) !== Number(currentUser.id)
    );
}

function setPeopleFilter(filter) {
    peopleFilter = filter;
    document
        .querySelectorAll("[data-filter]")
        .forEach((button) =>
            button.classList.toggle("active", button.dataset.filter === filter),
        );
}

async function loadPeople() {
    people = await api("friends", "list", {
        keyword: byId("people-search").elements.keyword.value,
    });
    renderPeople();
}

function renderPeople() {
    const list = byId("people-list");
    list.replaceChildren();
    const filtered = people.filter((person) => {
        if (peopleFilter === "friends") return person.status === "Accepted";
        if (peopleFilter === "incoming") return isIncoming(person);
        if (peopleFilter === "sent")
            return person.status === "Pending" && !isIncoming(person);
        return true;
    });
    for (const person of filtered) {
        const card = clone("person-template");
        setAvatar(card.querySelector(".person-avatar"), person);
        card.querySelector(".person-name").textContent = person.full_name;
        card.querySelector(".person-username").textContent =
            "@" + person.username;
        card.querySelector(".person-bio").textContent =
            person.bio || "No bio yet.";
        card.querySelector(".person-profile").addEventListener(
            "click",
            safely(() => showPage("profile", person.id)),
        );
        const actions = card.querySelector(".person-actions");
        const change = (action) => updateFriend(action, person.id);
        if (person.status === "Accepted") {
            actions.append(
                makeButton("Remove friend", () => {
                    if (confirm("Remove this friend?")) return change("remove");
                }),
            );
        } else if (isIncoming(person)) {
            actions.append(
                makeButton("Accept", () => change("accept"), true),
                makeButton("Decline", () => change("decline")),
            );
        } else if (person.status === "Pending") {
            actions.append("Request sent");
            actions.classList.add("status-text");
        } else {
            actions.append(
                makeButton(
                    person.status === "Declined" ? "Send again" : "Add friend",
                    () => change("request"),
                    true,
                ),
            );
        }
        list.append(card);
    }
    if (!filtered.length) list.append(emptyMessage("No people found."));
}

async function updateFriend(action, userId) {
    await api("friends", action, { user_id: userId });
    await refreshSidebar();
    await loadPeople();
    notify("Connection updated.");
}

async function refreshSidebar() {
    const allPeople = await api("friends", "list");
    groups = await api("groups", "list");
    const incoming = allPeople.filter(isIncoming);
    byId("pending-count").hidden = incoming.length === 0;
    byId("pending-count").textContent = incoming.length;
    const requests = byId("request-preview");
    requests.replaceChildren();
    for (const person of incoming.slice(0, 3)) {
        const preview = clone("preview-template");
        setAvatar(preview.querySelector(".preview-avatar"), person);
        preview.querySelector(".preview-name").textContent = person.full_name;
        preview.querySelector(".preview-info").textContent =
            "Sent a friend request";
        preview.addEventListener("click", safely(showIncoming));
        requests.append(preview);
    }
    if (!incoming.length) requests.append(sideEmpty("No pending requests."));

    const joinedGroups = groups.filter((group) => group.role);
    const groupPreview = byId("group-preview");
    groupPreview.replaceChildren();
    for (const group of joinedGroups.slice(0, 4)) {
        const preview = clone("preview-template");
        preview.querySelector(".preview-avatar").textContent = initials(
            group.name,
        );
        preview.querySelector(".preview-name").textContent = group.name;
        preview.querySelector(".preview-info").textContent =
            group.member_count + " members";
        preview.addEventListener(
            "click",
            safely(() => showPage("group", group.id)),
        );
        groupPreview.append(preview);
    }
    if (!joinedGroups.length)
        groupPreview.append(sideEmpty("You have not joined a group."));
}

function sideEmpty(text) {
    const item = document.createElement("p");
    item.className = "side-empty";
    item.textContent = text;
    return item;
}

async function showIncoming() {
    byId("people-search").reset();
    setPeopleFilter("incoming");
    await showPage("people");
}

async function loadGroups() {
    groups = await api("groups", "list");
    const list = byId("group-list");
    list.replaceChildren();
    for (const group of groups) {
        const card = clone("group-template");
        card.querySelector(".group-avatar").textContent = initials(group.name);
        card.querySelector(".group-title").textContent = group.name;
        card.querySelector(".group-description").textContent =
            group.description;
        card.querySelector(".group-meta").textContent =
            group.member_count +
            " members" +
            (group.role ? " · " + group.role : "");
        card.querySelector(".group-title").addEventListener(
            "click",
            safely(() => showPage("group", group.id)),
        );
        const actions = card.querySelector(".group-card-actions");
        if (group.role) {
            actions.append(
                makeButton(
                    "Open group",
                    () => showPage("group", group.id),
                    true,
                ),
            );
        } else {
            actions.append(
                makeButton(
                    "Join group",
                    () => updateGroup("join", group.id),
                    true,
                ),
            );
        }
        list.append(card);
    }
    if (!groups.length) list.append(emptyMessage("No groups yet."));
}

async function openGroup() {
    groups = await api("groups", "list");
    const group = groups.find((item) => Number(item.id) === selectedGroupId);
    if (!group) {
        await showPage("groups");
        return;
    }
    byId("group-initial").textContent = initials(group.name);
    byId("group-name").textContent = group.name;
    byId("group-description").textContent = group.description;
    byId("group-meta").textContent =
        group.member_count +
        " members" +
        (group.role ? " · " + group.role : "");
    const actions = byId("group-actions");
    actions.replaceChildren();
    byId("group-composer").replaceChildren();
    byId("group-posts").replaceChildren();
    if (!group.role) {
        actions.append(
            makeButton("Join group", () => updateGroup("join", group.id), true),
        );
        byId("group-posts").append(
            emptyMessage("Join the group to view its posts."),
        );
        return;
    }
    if (group.role === "Admin") {
        actions.append(
            makeButton("Delete group", async () => {
                if (confirm("Delete this group and all its posts?"))
                    await updateGroup("delete", group.id);
            }),
        );
    } else {
        actions.append(
            makeButton("Leave group", () => updateGroup("leave", group.id)),
        );
    }
    renderComposer("group-composer", group.id);
    await loadPosts();
}

async function updateGroup(action, id) {
    await api("groups", action, { group_id: id });
    await refreshSidebar();
    if (action === "delete") await showPage("groups");
    else if (currentPage === "group" || action === "join")
        await showPage("group", id);
    else await loadGroups();
    notify("Group updated.");
}

function setupConnections() {
    handleForm(byId("people-search"), loadPeople);
    document.querySelectorAll("[data-filter]").forEach((button) =>
        button.addEventListener("click", () => {
            setPeopleFilter(button.dataset.filter);
            renderPeople();
        }),
    );
    byId("see-requests").addEventListener("click", safely(showIncoming));
    byId("see-groups").addEventListener(
        "click",
        safely(() => showPage("groups")),
    );
    byId("back-groups").addEventListener(
        "click",
        safely(() => showPage("groups")),
    );
    byId("group-create-button").addEventListener(
        "click",
        () => (byId("group-form").hidden = false),
    );
    byId("cancel-group-form").addEventListener(
        "click",
        () => (byId("group-form").hidden = true),
    );
    handleForm(byId("group-form"), async (values) => {
        const group = await api("groups", "create", values);
        byId("group-form").reset();
        byId("group-form").hidden = true;
        await refreshSidebar();
        await showPage("group", group.id);
        notify("Group created.");
    });
}
