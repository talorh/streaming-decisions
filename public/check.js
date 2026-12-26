// The check page: Turnstile calls this by name once it's happy, and the form goes. A classic script, as it needs the name.
window.checkPassed = () => document.getElementById("check").requestSubmit();
