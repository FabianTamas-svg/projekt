fetch("/api/auth/me", { credentials: "same-origin" })
  .then((response) => response.json())
  .then(({ user }) => {
    const accountLink = document.querySelector("#account-nav-link");
    const adminLink = document.querySelector("#admin-nav-link");
    if (!accountLink) return;
    if (user) {
      accountLink.href = "/account";
      accountLink.textContent = "Fiókom";
      if (user.role === "admin") adminLink?.classList.remove("hidden");
    }
  })
  .catch(() => {});