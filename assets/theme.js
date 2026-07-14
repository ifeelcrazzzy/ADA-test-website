document.addEventListener('DOMContentLoaded', () => {

  /* ---------- Mobile menu ---------- */
  const menuBtn = document.getElementById('menuBtn');
  const mobileMenu = document.getElementById('mobileMenu');
  if (menuBtn && mobileMenu) {
    menuBtn.addEventListener('click', () => {
      const isOpen = mobileMenu.classList.contains('hidden') === false;
      mobileMenu.classList.toggle('hidden');
      menuBtn.setAttribute('aria-expanded', String(!isOpen));
    });
  }

  /* ---------- Reveal-on-scroll ---------- */
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));

  /* ---------- Cart drawer (real Shopify Ajax Cart API) ---------- */
  const cartOverlay = document.getElementById('cartOverlay');
  const cartDrawer = document.getElementById('cartDrawer');
  const cartHeading = document.getElementById('cartHeading');
  const cartItemsEl = document.getElementById('cartItems');
  const cartFooter = document.getElementById('cartFooter');
  const cartTotal = document.getElementById('cartTotal');

  function moneyFromCents(cents) {
    return '$' + (cents / 100).toFixed(2);
  }

  function renderCart(cart) {
    if (!cartHeading) return;
    cartHeading.textContent = 'My Shopping Bag (' + cart.item_count + ')';
    if (cart.item_count === 0) {
      cartItemsEl.innerHTML = '<p class="cart-empty">Your bag is empty.</p>';
      cartFooter.hidden = true;
      return;
    }
    cartFooter.hidden = false;
    cartTotal.textContent = moneyFromCents(cart.total_price) + ' ' + (window.ADA_CURRENCY || '');
    cartItemsEl.innerHTML = cart.items.map((item) => (
      '<div class="cart-line">' +
        '<div class="cart-item-img">' +
          '<img src="' + item.image + '" alt="' + item.product_title + '">' +
          '<button type="button" class="cart-remove-btn" data-key="' + item.key + '" aria-label="Remove ' + item.product_title + '">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 7h16M9 7V4h6v3M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="cart-item-row">' +
          '<p class="cart-item-title">' + item.product_title + '</p>' +
          '<div class="qty-stepper">' +
            '<button type="button" class="qtyMinus" data-key="' + item.key + '" data-qty="' + (item.quantity - 1) + '" aria-label="Decrease quantity">–</button>' +
            '<span>' + item.quantity + '</span>' +
            '<button type="button" class="qtyPlus" data-key="' + item.key + '" data-qty="' + (item.quantity + 1) + '" aria-label="Increase quantity">+</button>' +
          '</div>' +
        '</div>' +
      '</div>'
    )).join('');

    cartItemsEl.querySelectorAll('.qtyMinus, .qtyPlus').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qty = parseInt(btn.dataset.qty, 10);
        if (qty <= 0) { removeCartLine(btn.dataset.key); return; }
        changeCartLine(btn.dataset.key, qty);
      });
    });
    cartItemsEl.querySelectorAll('.cart-remove-btn').forEach((btn) => {
      btn.addEventListener('click', () => removeCartLine(btn.dataset.key));
    });
  }

  function fetchCart() {
    return fetch('/cart.js').then((r) => r.json()).then((cart) => { renderCart(cart); return cart; });
  }

  function changeCartLine(key, quantity) {
    fetch('/cart/change.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: key, quantity: quantity }),
    }).then((r) => r.json()).then(renderCart);
  }

  function removeCartLine(key) {
    changeCartLine(key, 0);
  }

  window.addToCart = function addToCart(variantId, quantity) {
    return fetch('/cart/add.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ id: variantId, quantity: quantity || 1 }] }),
    })
      .then((r) => r.json())
      .then(() => fetchCart())
      .then(() => openCart());
  };

  function openCart() {
    if (!cartOverlay) return;
    cartOverlay.classList.add('is-open');
    cartDrawer.classList.add('is-open');
    cartOverlay.setAttribute('aria-hidden', 'false');
    cartDrawer.setAttribute('aria-hidden', 'false');
  }
  function closeCart() {
    if (!cartOverlay) return;
    cartOverlay.classList.remove('is-open');
    cartDrawer.classList.remove('is-open');
    cartOverlay.setAttribute('aria-hidden', 'true');
    cartDrawer.setAttribute('aria-hidden', 'true');
  }

  const cartOpenBtn = document.getElementById('cartOpenBtn');
  const cartCloseBtn = document.getElementById('cartCloseBtn');
  if (cartOpenBtn) cartOpenBtn.addEventListener('click', () => { fetchCart(); openCart(); });
  if (cartCloseBtn) cartCloseBtn.addEventListener('click', closeCart);
  if (cartOverlay) cartOverlay.addEventListener('click', closeCart);
  if (cartItemsEl) fetchCart();

  /* ---------- Search drawer (real Shopify predictive search) ---------- */
  const searchOverlay = document.getElementById('searchOverlay');
  const searchPanel = document.getElementById('searchPanel');
  const searchInput = document.getElementById('searchInput');
  const searchResults = document.getElementById('searchResults');
  let searchDebounce;

  function renderSearchResults(products) {
    if (products.length === 0) {
      searchResults.innerHTML = '<p class="search-empty">No products found.</p>';
      return;
    }
    searchResults.innerHTML = products.map((p) => (
      '<a href="' + p.url + '" class="search-result">' +
        '<img src="' + (p.image || '') + '" alt="' + p.title + '" class="search-result-img">' +
        '<span class="search-result-title">' + p.title + '</span>' +
        '<span class="search-result-price">' + p.price + '</span>' +
      '</a>'
    )).join('');
  }

  function runPredictiveSearch(query) {
    if (!query) { searchResults.innerHTML = ''; return; }
    fetch('/search/suggest.json?q=' + encodeURIComponent(query) + '&resources[type]=product&resources[limit]=10&resources[options][unavailable_products]=last')
      .then((r) => r.json())
      .then((data) => {
        const products = (data.resources && data.resources.results && data.resources.results.products) || [];
        renderSearchResults(products.map((p) => ({
          title: p.title,
          url: p.url,
          image: p.featured_image ? p.featured_image.url : '',
          price: p.price,
        })));
      });
  }

  function openSearch() {
    if (!searchOverlay) return;
    searchOverlay.classList.add('is-open');
    searchPanel.classList.add('is-open');
    searchOverlay.setAttribute('aria-hidden', 'false');
    searchPanel.setAttribute('aria-hidden', 'false');
    searchInput.value = '';
    searchResults.innerHTML = '';
    setTimeout(() => searchInput.focus(), 150);
  }
  function closeSearch() {
    if (!searchOverlay) return;
    searchOverlay.classList.remove('is-open');
    searchPanel.classList.remove('is-open');
    searchOverlay.setAttribute('aria-hidden', 'true');
    searchPanel.setAttribute('aria-hidden', 'true');
  }

  document.querySelectorAll('.js-search-open').forEach((btn) => btn.addEventListener('click', openSearch));
  const searchCloseBtn = document.getElementById('searchCloseBtn');
  if (searchCloseBtn) searchCloseBtn.addEventListener('click', closeSearch);
  if (searchOverlay) searchOverlay.addEventListener('click', closeSearch);
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      clearTimeout(searchDebounce);
      const q = searchInput.value;
      searchDebounce = setTimeout(() => runPredictiveSearch(q), 200);
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeCart(); closeSearch(); }
  });

  /* ---------- Product page: gallery + accordion + add to bag ---------- */
  const mainImg = document.getElementById('mainImg');
  const viewLabel = document.getElementById('viewLabel');
  if (mainImg) {
    document.querySelectorAll('.pdp-thumb').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.pdp-thumb').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        mainImg.src = btn.dataset.src;
        mainImg.alt = btn.dataset.alt || '';
        viewLabel.textContent = btn.dataset.label;
      });
    });
    const viewToggle = document.getElementById('viewToggle');
    if (viewToggle) viewToggle.addEventListener('click', () => window.open(mainImg.src, '_blank'));
  }

  document.querySelectorAll('.pdp-side-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pane = document.getElementById(btn.dataset.target);
      const isOpen = btn.classList.contains('is-open');
      document.querySelectorAll('.pdp-side-btn').forEach((b) => b.classList.remove('is-open'));
      document.querySelectorAll('.pdp-side-pane').forEach((p) => { p.hidden = true; });
      if (!isOpen) {
        btn.classList.add('is-open');
        pane.hidden = false;
      }
    });
  });

  const addToBagBtn = document.getElementById('addToBagBtn');
  if (addToBagBtn) {
    addToBagBtn.addEventListener('click', () => {
      window.addToCart(addToBagBtn.dataset.variantId, 1);
    });
  }

  /* ---------- Generic cart page (templates/cart) qty/remove ---------- */
  document.querySelectorAll('.cart-page-qty-minus, .cart-page-qty-plus').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qty = parseInt(btn.dataset.qty, 10);
      changeCartLine(btn.dataset.key, Math.max(0, qty));
      setTimeout(() => window.location.reload(), 300);
    });
  });
  document.querySelectorAll('.cart-page-remove').forEach((btn) => {
    btn.addEventListener('click', () => {
      changeCartLine(btn.dataset.key, 0);
      setTimeout(() => window.location.reload(), 300);
    });
  });
});
