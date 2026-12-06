{
  const landingPage = document.querySelector('#landing-page');
  const registrationPage = document.querySelector('#registration-page');
  const homeLink = document.querySelector('.brand');
  const registrationLink = document.querySelector('.landing-cta');
  const contacts = document.querySelector('.landing-nav');
  const registrationPath = new URL(registrationLink.href).pathname.replace(/\/$/, '');

  function isRegistration(pathname) {
    return pathname.replace(/(?:\/index\.html|\.html|\/)$/, '') === registrationPath;
  }

  function showPage(registration, moveFocus = false) {
    const activePage = registration ? registrationPage : landingPage;
    const wasHidden = activePage.hidden;
    landingPage.hidden = registration;
    registrationPage.hidden = !registration;
    contacts.hidden = registration;
    document.body.classList.toggle('landing', !registration);
    document.title = activePage.dataset.title;

    if (moveFocus && wasHidden) {
      const confirmedHeading = activePage.querySelector('#confirmed:not([hidden]) h2');
      (confirmedHeading || activePage.querySelector('h1')).focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    if (registration && wasHidden) document.dispatchEvent(new Event('site:registration'));
  }

  function navigate(event, link) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey
      || event.shiftKey || event.altKey || link.target || link.origin !== location.origin) return;

    event.preventDefault();
    if (link.href !== location.href) history.pushState(null, '', link.href);
    showPage(isRegistration(link.pathname), true);
  }

  homeLink.addEventListener('click', event => navigate(event, homeLink));
  registrationLink.addEventListener('click', event => navigate(event, registrationLink));
  window.addEventListener('popstate', () => showPage(isRegistration(location.pathname), true));
  showPage(isRegistration(location.pathname));
}
