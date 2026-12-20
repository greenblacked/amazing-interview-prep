(function () {
  var choice = null;
  try {
    var saved = window.localStorage.getItem("interview:theme");
    if (saved === "light" || saved === "dark") choice = saved;
  } catch (e) {}
  if (choice) document.documentElement.setAttribute("data-theme", choice);
})();
