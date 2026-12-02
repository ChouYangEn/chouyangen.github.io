document.getElementById('year').textContent = new Date().getFullYear();
const filterButtons = document.querySelectorAll('.filter-button');
const cards = document.querySelectorAll('.gallery-card');
filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    filterButtons.forEach((item) => item.classList.remove('is-active'));
    button.classList.add('is-active');
    const selected = button.dataset.filter;
    cards.forEach((card) => {
      card.hidden = selected !== 'all' && card.dataset.category !== selected;
    });
  });
});
