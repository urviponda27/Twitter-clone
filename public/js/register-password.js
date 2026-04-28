const passwordInput = document.getElementById("password");
const confirmPasswordInput = document.getElementById("confirmPassword");
const signupBtn = document.getElementById("signupBtn");
const togglePassword = document.getElementById("togglePassword");

passwordInput.addEventListener("input", function () {
  confirmPasswordInput.value = passwordInput.value;
  signupBtn.disabled = passwordInput.value.length < 8;
});

togglePassword.addEventListener("click", function () {
  passwordInput.type = passwordInput.type === "password" ? "text" : "password";
});
