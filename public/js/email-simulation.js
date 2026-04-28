const timerElement = document.getElementById("timer");
const resendBtn = document.getElementById("resendBtn");
const enterOtpBtn = document.getElementById("enterOtpBtn");

let timeLeft = Number(timerElement.textContent);

const countdown = setInterval(function () {
  timeLeft--;
  timerElement.textContent = timeLeft;

  if (timeLeft <= 0) {
    clearInterval(countdown);

    timerElement.textContent = "expired";

    enterOtpBtn.disabled = true;
    enterOtpBtn.style.opacity = "0.5";
    enterOtpBtn.style.cursor = "not-allowed";

    resendBtn.hidden = false;
    resendBtn.disabled = false;
  }
}, 1000);
