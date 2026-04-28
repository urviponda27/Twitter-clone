const nameInput = document.getElementById("displayName");
const nameCount = document.getElementById("nameCount");

nameInput.addEventListener("input", function () {
  nameCount.textContent = nameInput.value.length + " / 50";
});

const monthSelect = document.getElementById("month");
const daySelect = document.getElementById("day");
const yearSelect = document.getElementById("year");
const dobInput = document.getElementById("dob");

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

for (let i = 0; i < months.length; i++) {
  const option = document.createElement("option");
  option.value = i + 1;
  option.textContent = months[i];
  monthSelect.appendChild(option);
}

for (let i = 1; i <= 31; i++) {
  const option = document.createElement("option");
  option.value = i;
  option.textContent = i;
  daySelect.appendChild(option);
}

const currentYear = new Date().getFullYear();

for (let i = currentYear; i >= 1900; i--) {
  const option = document.createElement("option");
  option.value = i;
  option.textContent = i;
  yearSelect.appendChild(option);
}

function updateDob() {
  const month = monthSelect.value;
  const day = daySelect.value;
  const year = yearSelect.value;

  if (month && day && year) {
    const formattedMonth = month.padStart(2, "0");
    const formattedDay = day.padStart(2, "0");

    dobInput.value = `${year}-${formattedMonth}-${formattedDay}`;
  }
}

monthSelect.addEventListener("change", updateDob);
daySelect.addEventListener("change", updateDob);
yearSelect.addEventListener("change", updateDob);
const timeZoneInput = document.getElementById("timeZone");

if (timeZoneInput) {
  timeZoneInput.value =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}
