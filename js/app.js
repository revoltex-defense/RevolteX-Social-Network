// The current signed-in user and visible screen.
const byId = (id) => document.getElementById(id);
let currentUser = null;
let currentPage = "feed";
let selectedProfileId = null;
let selectedGroupId = null;
let authMode = "login";
let toastTimer;

// Send form data (including optional images) to the PHP backend.
async function api(file, action, values = {}) {
    const body = values instanceof FormData ? values : new FormData();
    if (!(values instanceof FormData)) {
        Object.entries(values).forEach(([name, value]) =>
            body.append(name, value),
        );
    }
    body.set("action", action);
    const response = await fetch("php/" + file + ".php", {
        method: "POST",
        body,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Request failed.");
    return result;
}

function notify(message, error = false) {
    const toast = byId("toast");
    toast.textContent = message;
    toast.classList.toggle("error", error);
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.hidden = true), 4000);
}

function safely(handler) {
    return async (...args) => {
        try {
            await handler(...args);
        } catch (error) {
            notify(error.message, true);
        }
    };
}

function handleForm(form, handler) {
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        try {
            await handler(new FormData(form));
        } catch (error) {
            notify(error.message, true);
        } finally {
            button.disabled = false;
        }
    });
}

function clone(templateId) {
    return byId(templateId).content.firstElementChild.cloneNode(true);
}

function emptyMessage(text) {
    const item = clone("empty-template");
    item.textContent = text;
    return item;
}

// Text content is assigned with textContent, so user posts are never treated as HTML.
function setAvatar(element, person) {
    element.replaceChildren();
    if (person.photo_path) {
        const image = document.createElement("img");
        image.src = person.photo_path;
        image.alt = "";
        image.addEventListener(
            "error",
            () => (element.textContent = initials(person.full_name)),
        );
        element.append(image);
    } else {
        element.textContent = initials(person.full_name || person.name);
    }
}

function initials(name) {
    return (name || "?")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase();
}

function makeButton(text, handler, primary = false) {
    const button = clone("button-template");
    button.textContent = text;
    if (primary) {
        button.classList.remove("secondary");
        button.classList.add("primary");
    }
    button.addEventListener(
        "click",
        safely(async () => {
            button.disabled = true;
            try {
                await handler();
            } finally {
                button.disabled = false;
            }
        }),
    );
    return button;
}

function displayDate(value) {
    return new Date(value.replace(" ", "T")).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

function setAuthMode(mode) {
    authMode = mode;
    const registering = mode === "register";
    byId("registration-fields").hidden = !registering;
    byId("registration-fields")
        .querySelectorAll("input")
        .forEach((input) => (input.disabled = !registering));
    byId("auth-title").textContent = registering
        ? "Create your account"
        : "Welcome back";
    byId("auth-description").textContent = registering
        ? "Join the RevolteX community."
        : "Sign in to your RevolteX account.";
    byId("auth-submit").textContent = registering
        ? "Create account"
        : "Sign in";
    byId("switch-label").textContent = registering
        ? "Already a member?"
        : "New here?";
    byId("auth-switch").textContent = registering
        ? "Sign in"
        : "Create account";
    byId("auth-form").elements.password.autocomplete = registering
        ? "new-password"
        : "current-password";
    byId("auth-error").hidden = true;
}

function updateHeader() {
    byId("header-name").textContent = currentUser.full_name;
    setAvatar(byId("header-avatar"), currentUser);
}

async function startSession(user) {
    currentUser = user;
    byId("auth-page").hidden = !!user;
    byId("app").hidden = !user;
    if (user) {
        updateHeader();
        await refreshSidebar();
        await showPage("feed");
    }
}

async function showPage(page, id = null) {
    currentPage = page;
    document
        .querySelectorAll(".page")
        .forEach((section) => (section.hidden = section.id !== page + "-page"));
    document.querySelectorAll(".nav-link").forEach((button) => {
        const section = page === "group" ? "groups" : page;
        button.classList.toggle("active", button.dataset.page === section);
    });
    window.scrollTo(0, 0);
    if (page === "feed") {
        renderComposer("feed-composer");
        await loadPosts();
    } else if (page === "people") {
        await loadPeople();
    } else if (page === "groups") {
        await loadGroups();
    } else if (page === "group") {
        selectedGroupId = Number(id);
        await openGroup();
    } else if (page === "profile") {
        selectedProfileId = Number(id || currentUser.id);
        await loadProfile();
    }
}

async function loadProfile() {
    const profile = await api("account", "profile", {
        user_id: selectedProfileId,
    });
    setAvatar(byId("profile-avatar"), profile);
    byId("profile-name").textContent = profile.full_name;
    byId("profile-username").textContent = "@" + profile.username;
    byId("profile-bio").textContent = profile.bio || "No bio yet.";
    byId("profile-joined").textContent = "Joined " + profile.join_date;
    byId("profile-friends").textContent = profile.friend_count + " friends";
    const own = Number(profile.id) === Number(currentUser.id);
    byId("edit-profile-button").hidden = !own;
    byId("profile-form").hidden = true;
    const form = byId("profile-form");
    form.elements.full_name.value = profile.full_name;
    form.elements.bio.value = profile.bio;
    form.elements.photo.value = "";
    await loadPosts();
}

document.addEventListener("DOMContentLoaded", async () => {
    byId("auth-switch").addEventListener("click", () =>
        setAuthMode(authMode === "login" ? "register" : "login"),
    );
    handleForm(byId("auth-form"), async (values) => {
        try {
            byId("auth-error").hidden = true;
            const user = await api("account", authMode, values);
            byId("auth-form").reset();
            await startSession(user);
        } catch (error) {
            byId("auth-error").textContent = error.message;
            byId("auth-error").hidden = false;
        }
    });
    byId("logout-button").addEventListener(
        "click",
        safely(async () => {
            await api("account", "logout");
            await startSession(null);
            setAuthMode("login");
        }),
    );
    byId("home-button").addEventListener(
        "click",
        safely(() => showPage("feed")),
    );
    byId("refresh-feed").addEventListener("click", safely(loadPosts));
    byId("account-button").addEventListener(
        "click",
        safely(() => showPage("profile")),
    );
    document.querySelectorAll("[data-page]").forEach((button) => {
        button.addEventListener(
            "click",
            safely(() => {
                if (button.dataset.page === "people") {
                    byId("people-search").reset();
                    setPeopleFilter("all");
                }
                return showPage(button.dataset.page);
            }),
        );
    });
    handleForm(byId("top-search"), async (values) => {
        byId("people-search").elements.keyword.value = values.get("keyword");
        setPeopleFilter("all");
        await showPage("people");
    });
    byId("edit-profile-button").addEventListener(
        "click",
        () => (byId("profile-form").hidden = false),
    );
    byId("profile-cancel").addEventListener(
        "click",
        () => (byId("profile-form").hidden = true),
    );
    handleForm(byId("profile-form"), async (values) => {
        currentUser = await api("account", "update", values);
        updateHeader();
        await loadProfile();
        notify("Profile saved.");
    });
    setupConnections();
    try {
        await startSession(await api("account", "session"));
    } catch (error) {
        byId("auth-error").textContent =
            "Could not connect. Start Apache and MySQL and import setup.sql.";
        byId("auth-error").hidden = false;
    }
});
