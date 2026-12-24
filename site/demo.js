const rows = document.querySelectorAll('.class');
rows.forEach((row) => row.addEventListener('click', () => {
    rows.forEach((r) => r.setAttribute('aria-pressed', r === row));
    for (const key of ['score', 'difficulty', 'again', 'count']) document.getElementById(key).textContent = row.dataset[key];
    document.querySelector('.big').className = `big ${row.dataset.level}`;
}));
