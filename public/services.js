// My services: each switch saves as it's flipped. Without this, the form has a Save button.
import { sendForm } from "./net.js";

const form = document.getElementById("services"), said = document.getElementById("said");
document.documentElement.classList.add("scripted");
let saving = Promise.resolve();

form.addEventListener("change", () => {
	// One after another, so the last flip is the one that's kept.
	saving = saving.then(async () => {
		try {
			await sendForm(form);
			said.textContent = "Saved.";
		} catch (err) {
			said.textContent = err.message;
		}
	});
});
