import { html, type SafeHtml } from "../../../shared/html.ts";
import { layout } from "../../../ui/layout.ts";

export const aboutPage = (): SafeHtml => layout({ title: "About" }, html`<h1 class="big">About Decisions</h1><div class="read">
<p>Decisions helps a family pick something to watch from the Australian streaming services it already has.</p>
<h2>Where the listings come from</h2><p>Streaming information and images are provided by <a href="https://www.movieofthenight.com/about/api" rel="noopener">Streaming Availability API by Movie of the Night</a>. They're refreshed every night. A title can still move before we hear about it.</p>
<p>Only what's included with a service is shown: nothing to rent or buy, and no paid add-on channels. Names, logos and artwork belong to their owners. This site isn't connected with any of them.</p>
<h2>How suggestions work</h2><p>When you describe what you feel like, an AI model on Cloudflare picks from the titles on your services and says why. It can be wrong. The listings have no G, PG or M classifications, so check a title's rating yourself before putting it on for children.</p>
<h2>Privacy</h2><p>There are no accounts. Two cookies remember that you passed the check at the door and which services you have. What you search for isn't stored. How many suggestions you've had is counted for the day, against a code made from your connection that can't be turned back into your address. Posters load straight from Movie of the Night, so it can see your device's internet address, but not which page you're on.</p></div>`);
