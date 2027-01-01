// Sends the form without leaving the page, so that nothing typed is lost when it fails.
const form = document.querySelector('.contact form');
const button = form.querySelector('button');
const label = button.textContent;
const show = (name) => {
  for (const id of ['received', 'failed']) document.getElementById(id).toggleAttribute('data-shown', id === name);
  if (name) document.getElementById(name).focus();
};

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  show();
  button.disabled = true;
  button.textContent = form.dataset.sending;
  try {
    const answer = await fetch(location.pathname + location.search, { method: 'POST', body: new URLSearchParams(new FormData(form)), headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    if (answer.status !== 204) throw new Error(String(answer.status));
    form.reset();
    form.hidden = true;
    show('received');
  } catch {
    show('failed');
  }
  button.disabled = false;
  button.textContent = label;
});
