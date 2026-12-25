const names = document.querySelectorAll('.prof');
names.forEach((name) => name.addEventListener('click', () => {
    names.forEach((n) => n.setAttribute('aria-pressed', n === name));
    document.getElementById('name').textContent = name.textContent;
    for (const key of ['score', 'difficulty', 'again', 'count']) document.getElementById(key).textContent = name.dataset[key];
}));
