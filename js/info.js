// "Info" tab: what the site is for, FAQ, terms/disclaimer and privacy notice.
// Edit OPERATOR_NAME / CONTACT_EMAIL in js/config.js.

export function infoHtml({ operator, contact, esc, demo }) {
  const who = esc(operator || 'the UG Swapper team');
  const mail = contact ? `<a href="mailto:${esc(contact)}">${esc(contact)}</a>` : '<i>the contact address shown on this page</i>';
  const updated = '30 November 2026';
  const toc = [['about', 'About'], ['how', 'How it works'], ['faq', 'FAQ'], ['terms', 'Disclaimer & terms'],
    ['privacy', 'Privacy & data'], ['device', 'Storage on your device'], ['rights', 'Your rights'], ['contact', 'Contact']];
  return `
  <section class="page info">
    <h1>About UG Swapper</h1>
    <p class="lead">A simple place for students to swap seminar and class slots with each other.</p>
    <nav class="toc scroll" aria-label="On this page">${toc.map(([id, t]) => `<a href="#info" data-jump="${id}">${t}</a>`).join('')}</nav>
    ${demo ? '<p class="note">You are viewing the demo. All students, numbers and posts here are made up, and nothing you enter leaves your browser.</p>' : ''}

    <h2 id="about">Why this site exists</h2>
    <p>Seminar groups are allocated centrally. Once you get your timetable, it is hard to change it, even when a slot clashes with a job, caring responsibilities, a society, a commute or another module. Very often another student in the same module has exactly the opposite problem.</p>
    <p>Existing ways to find that person are hard to find and not widely known. UG Swapper does one job: help two students who would both benefit from swapping find each other, agree, and then go through the official change process together.</p>

    <h2 id="how">How it works</h2>
    <ol class="plain">
      <li><b>Sign in</b> with your university e-mail. You get a one-time code — there is no password to remember or leak.</li>
      <li><b>Add your classes</b> (module, day, time) and mark the ones you’d like to swap. Optionally say which days would suit you better.</li>
      <li><b>Find a swap.</b> You see open slots for your modules, best matches first. Send a request offering one of your slots.</li>
      <li><b>Agree.</b> If the other student accepts, you both see each other’s contact details and can chat.</li>
      <li><b>Make it official.</b> Both of you ask your department to approve the change. When it is approved, you both press “We’ve swapped” and the slots swap in your timetables here.</li>
    </ol>

    <h2 id="faq">Frequently asked questions</h2>
    <dl class="faq">
      <dt>Is this an official University of Warwick service?</dt>
      <dd>No. It is an independent student project. It is not run, approved or endorsed by the University of Warwick or any of its departments.</dd>
      <dt>Does a swap here change my official timetable?</dt>
      <dd>No. Only your department can change your allocation. Your official timetable (for example in Tabula) always takes priority over anything shown here.</dd>
      <dt>Who can see my phone number and e-mail?</dt>
      <dd>Only students whose swap request you accepted, or who accepted yours. Everyone else sees only your name, course, year and the slots you marked as open.</dd>
      <dt>Can I swap with a student in another year?</dt>
      <dd>No. Students in different years take different modules, so you only see and can only request slots from students in your own year of study (Foundation, Year 1, 2, 3 …). The database refuses any request between years.</dd>
      <dt>Does it cost anything?</dt>
      <dd>No. The site is free. Swaps must never involve money or any other payment.</dd>
      <dt>How do I delete everything?</dt>
      <dd>Profile → “Delete my account”. This permanently removes your account, profile, contacts, classes, requests, messages and forum posts.</dd>
      <dt>Where do the term dates and module lists come from?</dt>
      <dd>Term dates come from the University’s public Tabula API. Module and department lists come from a starter list and, where configured, from Tabula. Module details entered by students are not checked.</dd>
    </dl>

    <h2 id="terms">Disclaimer and terms of use</h2>
    <p class="small muted">Last updated ${updated}. By using UG Swapper you agree to these terms. If you do not agree, please do not use the site.</p>

    <h3>1. Independent project, no affiliation</h3>
    <p>UG Swapper is operated by ${who} as an independent, non-commercial student project. It is <b>not affiliated with, endorsed by, sponsored by or acting on behalf of the University of Warwick</b>, Warwick Business School, any academic department, the Students’ Union or any member of staff. Any reference to the University, its modules, departments or systems is made only to describe what the site is for. All names and trademarks belong to their owners.</p>

    <h3>2. Not an official process — no guarantee of a swap</h3>
    <p>Agreeing a swap on this site does <b>not</b> change your official allocation. Every change must be requested and approved through your department’s own process, which may have its own rules, deadlines and reasons to refuse. We do not guarantee that any swap will be approved, that a matching student exists, or that a slot shown here is still available. Until your department confirms a change, you must keep attending the classes you are officially allocated to. You are solely responsible for knowing and following your department’s and the University’s rules, including attendance, monitoring and visa-related attendance requirements.</p>

    <h3>3. No legal relationship and no obligations</h3>
    <p>The site is provided free of charge, as a convenience, on an <b>“as is” and “as available”</b> basis. Using it does not create any contract, partnership, agency, employment or fiduciary relationship between you and the operator. The operator has no obligation to provide, maintain, support, update or continue the site and may change, suspend or close it, or any part of it, at any time without notice.</p>
    <p>Any arrangement about a swap is made <b>only between the students involved</b>. The operator is not a party to it, does not broker, check, enforce or guarantee it, and is not responsible for whether either student keeps their word. Sending, accepting or confirming a request is not legally binding on either student, and either of you may change your mind at any time.</p>

    <h3>4. No warranties</h3>
    <p>To the fullest extent permitted by law, the operator gives no warranty or representation of any kind, express or implied, including about accuracy, completeness, reliability, availability, security, fitness for a particular purpose or freedom from errors or viruses. Information on the site comes from students and from third parties (including the University’s public API). It may be wrong, incomplete or out of date. Always check against official sources before acting on it.</p>

    <h3>5. Limitation of liability</h3>
    <p>To the fullest extent permitted by law, the operator is not liable for any loss or damage of any kind arising from or connected with your use of, or inability to use, the site or any agreement made through it. This includes, for example, missed classes, timetable clashes, academic penalties or lost marks, attendance warnings, refused change requests, disputes with other students, loss of data, or any indirect or consequential loss, however caused.</p>
    <p>Nothing in these terms excludes or limits liability that cannot be excluded or limited under the law of England and Wales, such as liability for death or personal injury caused by negligence, or for fraud, or your statutory rights as a consumer.</p>

    <h3>6. Your responsibilities and acceptable use</h3>
    <p>When using the site you agree to:</p>
    <ul>
      <li>use your own university e-mail and give true information about yourself and your classes;</li>
      <li>list only classes you are actually allocated to, and keep them up to date (switch off or delete slots you no longer have);</li>
      <li>never ask for, offer or accept money, goods or favours for a swap;</li>
      <li>use other students’ contact details only to arrange the swap, never share them, and never add them to mailing lists or group chats without permission;</li>
      <li>not harass, threaten, insult, discriminate against or impersonate anyone, and not post spam, advertising, illegal, obscene or hateful content;</li>
      <li>not post anyone else’s personal data, or sensitive information about yourself (such as health details);</li>
      <li>not try to break, overload, scrape or bypass the security of the site, or access data you are not meant to see.</li>
    </ul>
    <p>The operator may remove content, restrict features or close accounts that break these terms or harm other users, without notice.</p>

    <h3>7. Content posted by users</h3>
    <p>Profiles, classes, messages and forum posts are written by users, who are solely responsible for them. They do not reflect the views of the operator. Content is not checked before it appears. If you see something that is wrong, offensive or unsafe, please report it (see Contact) and it will be reviewed as soon as reasonably possible.</p>

    <h3>8. Links and third-party services</h3>
    <p>The site links to and relies on third-party services (such as the University’s websites, Supabase, Vercel and e-mail providers). The operator does not control them and is not responsible for their content, availability or privacy practices.</p>

    <h3>9. Changes and governing law</h3>
    <p>These terms may be updated. The date at the top shows the latest version; continuing to use the site means you accept the updated terms. These terms are governed by the law of England and Wales.</p>

    <h2 id="privacy">Privacy and data collection</h2>
    <p>This notice explains what personal data UG Swapper collects, why, who can see it and how long it is kept, as required by the UK GDPR and the Data Protection Act 2018. The data controller is ${who}${contact ? ` (contact: ${mail})` : ''}.</p>
    <div class="scroll"><table class="data">
      <thead><tr><th>Data</th><th>Why</th><th>Who can see it</th></tr></thead>
      <tbody>
        <tr><td>University e-mail, sign-in times</td><td>To let you sign in and to keep the site limited to students</td><td>Only you (and the operator for running the service)</td></tr>
        <tr><td>Name, course, year</td><td>So other students know who they are swapping with</td><td>All signed-in students</td></tr>
        <tr><td>Contact e-mail, phone, other contact</td><td>So you can arrange a swap you agreed to</td><td>You, and only students with an accepted or completed swap with you</td></tr>
        <tr><td>Classes you add (module, day, time, room, notes)</td><td>To find matching swaps</td><td>All signed-in students, if marked “open to swap”</td></tr>
        <tr><td>Swap requests and chat messages</td><td>To agree a swap</td><td>Only the two students involved</td></tr>
        <tr><td>Forum threads and replies</td><td>Discussion between students</td><td>All signed-in students</td></tr>
        <tr><td>Visit counter: a random ID created by your browser, and the date</td><td>To show how many people used the site today, yesterday and in the last 30 days</td><td>Nobody — only the totals are shown. It contains no name, e-mail or IP address</td></tr>
      </tbody>
    </table></div>
    <h3>What we do not do</h3>
    <ul>
      <li>We do not sell, rent or give your data to anyone for marketing.</li>
      <li>We do not show advertising and do not use analytics or tracking cookies.</li>
      <li>We do not build profiles of you or make automated decisions about you.</li>
      <li>We do not collect special category data (health, religion, ethnicity and so on) — please don’t post it.</li>
    </ul>
    <h3>Lawful basis</h3>
    <p>We process your data on the basis of legitimate interests: running a service you chose to use, keeping it limited to students and keeping it safe. Contact details are shared with another student only when you accept a swap or the other student accepts yours, which is your choice. You can remove that information at any time.</p>
    <h3>Service providers</h3>
    <p>Data is stored and processed by service providers acting on the operator’s instructions: <b>Supabase</b> (database and sign-in), <b>Vercel</b> (website hosting; like most hosts it may log IP addresses briefly for security), and the e-mail provider used to send sign-in codes. Fonts are loaded from <b>Google Fonts</b> and the database library from <b>jsDelivr</b>; these services receive your IP address when your browser downloads files from them. Some providers may process data outside the UK under appropriate safeguards, such as the UK International Data Transfer Agreement or adequacy regulations.</p>
    <h3>How long we keep data</h3>
    <p>Your account data is kept until you delete your account. Deleting it removes your profile, contact details, classes, requests, messages and forum posts immediately. Copies may remain in the providers’ encrypted backups for a short period before they expire. Visit-counter records are deleted automatically after about 13 months.</p>
    <h3>Security</h3>
    <p>Access to data is enforced by the database itself (row-level security), not just by the website, and sign-in uses one-time codes instead of passwords. No online service can be completely secure, so please share only what is needed to arrange a swap.</p>

    <h2 id="device">Storage on your device</h2>
    <p>The site uses your browser’s local storage, not tracking cookies. It stores your sign-in session (strictly necessary to keep you signed in) and the random ID used for the visit counter. In demo mode it also stores the made-up demo data. You can clear all of it at any time in your browser settings; you will then need to sign in again.</p>

    <h2 id="rights">Your rights</h2>
    <p>Under the UK GDPR you have the right to access your data, correct it, delete it, restrict or object to its processing, and receive a copy in a portable format. You can correct most data yourself in your profile and timetable, and delete everything with “Delete my account”. For anything else, contact us (below). If you are unhappy with how your data is handled, you can complain to the Information Commissioner’s Office: <a href="https://ico.org.uk/make-a-complaint/">ico.org.uk</a>.</p>

    <h2 id="contact">Contact</h2>
    <p>Questions, reports of inappropriate content, or data requests: ${mail}.</p>
  </section>`;
}
