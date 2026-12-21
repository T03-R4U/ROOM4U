// Room4U account menu shared by Admin and Student.
function textValue(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function unwrapProfile(value) {
  let current = value;
  for (let i = 0; i < 5 && current && typeof current === "object"; i++) {
    const next = current.profile ?? current.user ?? current.data ?? current.result;
    if (!next || next === current) break;
    current = next;
  }
  return current && typeof current === "object" ? current : {};
}

function getAccountInfo(authUser, pageRole) {
  const profile = unwrapProfile(authUser?.profile);
  const fullName = textValue(
    profile.display_name, profile.displayName, profile.full_name, profile.fullName,
    profile.name, profile.username, profile.user_name,
    [profile.first_name, profile.last_name].filter(Boolean).join(" "),
    [profile.firstName, profile.lastName].filter(Boolean).join(" "),
    authUser?.displayName
  );
  const email = textValue(authUser?.email, profile.email, profile.email_address);
  const name = fullName || (email ? email.split("@")[0] : "Người dùng");
  const role = textValue(profile.role_name, profile.roleName, profile.role, pageRole);
  const roleLabel = /admin|administrator|quản trị/i.test(role)
    ? "Quản trị viên" : /student|sinh viên/i.test(role) ? "Sinh viên" : role || "Tài khoản";
  const photoURL = textValue(authUser?.photoURL, profile.photo_url, profile.photoURL, profile.avatar_url, profile.avatarUrl);
  return { name, email, roleLabel, photoURL };
}

function initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length > 1 ? (parts[0][0] + parts.at(-1)[0]).toUpperCase() : (parts[0] || "U").slice(0, 2).toUpperCase();
}

function loadStylesheet() {
  const href = new URL("../css/profile-menu.css", import.meta.url).href;
  if (document.querySelector(`link[data-room4u-profile-css="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet"; link.href = href; link.dataset.room4uProfileCss = href;
  document.head.appendChild(link);
}

function findTrigger() {
  return document.querySelector(".profile-button, .admin-profile, .s08-admin-profile, [data-profile-trigger]");
}

function buildDetails(account) {
  const panel = document.createElement("section");
  panel.className = "room4u-account-details";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Thông tin tài khoản");
  const heading = document.createElement("div");
  heading.className = "room4u-account-details__heading";
  heading.textContent = "Thông tin tài khoản";
  const makeRow = (label, value) => {
    const row = document.createElement("div"); row.className = "room4u-account-details__row";
    const caption = document.createElement("span"); caption.textContent = label;
    const content = document.createElement("strong"); content.textContent = value || "Chưa cập nhật";
    row.append(caption, content); return row;
  };
  panel.append(heading, makeRow("Tên tài khoản", account.name), makeRow("Email", account.email));
  return panel;
}

export function initProfileMenu(authUser, pageRole = "") {
  loadStylesheet();
  const trigger = findTrigger();
  if (!trigger || trigger.dataset.accountMenuReady === "true") return;
  trigger.dataset.accountMenuReady = "true";
  const account = getAccountInfo(authUser, pageRole);

  const nameNode = trigger.querySelector("[data-user-name], [data-profile-name], .profile-copy strong, .admin-profile strong, .s08-admin-profile strong");
  const roleNode = trigger.querySelector("[data-user-role], [data-profile-role], .profile-copy small, .admin-profile small, .s08-admin-profile small");
  const avatar = trigger.querySelector(".profile-avatar, .admin-avatar, .s08-admin-avatar, [data-profile-avatar]");
  if (nameNode) nameNode.textContent = account.name;
  if (roleNode) roleNode.textContent = account.roleLabel;
  if (avatar) {
    if (account.photoURL) {
      const img = document.createElement("img"); img.src = account.photoURL; img.alt = "";
      avatar.replaceChildren(img);
    } else avatar.textContent = initials(account.name);
  }

  // Put the details directly below the account control in normal document flow.
  const area = document.createElement("div"); area.className = "room4u-account-area";
  trigger.parentNode.insertBefore(area, trigger);
  area.append(trigger);
  const panel = buildDetails(account); area.append(panel);
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", "room4u-account-details");
  panel.id = "room4u-account-details";
  if (trigger.tagName === "BUTTON") trigger.type = "button";

  const header = trigger.closest("header");
  if (header) header.classList.add("room4u-account-header-expanded");
  const right = area.parentElement;
  if (right) right.classList.add("room4u-account-header-right");

  let pinned = false;
  const setOpen = open => {
    panel.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
  };
  area.addEventListener("mouseenter", () => setOpen(true));
  area.addEventListener("mouseleave", () => { if (!pinned) setOpen(false); });
  trigger.addEventListener("click", event => {
    event.preventDefault(); pinned = !pinned; setOpen(pinned);
  });
  document.addEventListener("click", event => {
    if (!area.contains(event.target)) { pinned = false; setOpen(false); }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") { pinned = false; setOpen(false); }
  });
}
