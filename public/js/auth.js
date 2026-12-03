


const form = document.getElementById("authForm");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const loginBtn = document.getElementById("loginBtn");
const registerBtn = document.getElementById("registerBtn");
const authMessage = document.getElementById("authMessage");

function showMessage(text) {
  authMessage.textContent = text;
}


function setBusy(busy) {
  loginBtn.disabled = busy;
  registerBtn.disabled = busy;
}



async function submitCredentials(endpoint, busyText) {
  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  if (!username || !password) {
    showMessage("Please enter a username and a password.");
    return;
  }

  setBusy(true);
  showMessage(busyText);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Something went wrong.");
    }


    window.location.href = "/";
  } catch (error) {
    showMessage(error.message);
    setBusy(false);
  }
}


form.addEventListener("submit", (event) => {
  event.preventDefault();
  submitCredentials("/api/auth/login", "Logging in...");
});

registerBtn.addEventListener("click", () => {
  submitCredentials("/api/auth/register", "Creating your account...");
});


(async function redirectIfLoggedIn() {
  try {
    const response = await fetch("/api/auth/me");

    if (response.ok) {
      window.location.href = "/";
    }
  } catch (error) {


  }
})();