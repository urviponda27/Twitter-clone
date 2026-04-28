const usernameInput = document.getElementById("username");
const nextBtn = document.getElementById("nextBtn");
const checkIcon = document.getElementById("checkIcon");

usernameInput.addEventListener("input", function () {
  const username = usernameInput.value.trim();

  if (username.length >= 3) {
    nextBtn.disabled = false;
    checkIcon.style.display = "block";
  } else {
    nextBtn.disabled = true;
    checkIcon.style.display = "none";
  }
});
