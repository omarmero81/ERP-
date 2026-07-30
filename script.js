/* ============================================================
   PROSTOCK ERP — SCRIPT.JS
   Architecture: products[] → validate → update state → 
                 save localStorage → render UI → toast
   ============================================================ */

'use strict';

/* ── CONSTANTS ──────────────────────────────────────────── */
const STORAGE_KEY = 'erp_products';

/* ── STATE ──────────────────────────────────────────────── */
let products    = [];
let editingId   = null;      // null = add mode, string = edit mode
let deleteTargetId = null;   // ID pending delete confirmation
let searchTerm  = '';
let filterCat   = '';

/* ── SELECTORS ──────────────────────────────────────────── */
const $ = id => document.getElementById(id);

const inputName     = $('input-name');
const inputPrice    = $('input-price');
const inputQty      = $('input-qty');
const inputCategory = $('input-category');
const inputDesc     = $('input-desc');
const submitBtn     = $('submit-btn');
const cancelBtn     = $('cancel-edit-btn');
const formTitle     = $('form-title');
const formErrors    = $('form-errors');
const formPanel     = document.querySelector('.form-panel');

const searchInput   = $('search-input');
const categoryFilter= $('category-filter');
const clearFiltersBtn=$('clear-filters-btn');

const productTbody  = $('product-tbody');
const emptyState    = $('empty-state');
const emptyTitle    = $('empty-title');
const emptyDesc     = $('empty-desc');
const productTable  = $('product-table');
const recordsCount  = $('records-count');

const statProducts  = $('stat-total-products');
const statValue     = $('stat-total-value');
const statQty       = $('stat-total-qty');
const statCats      = $('stat-categories');

const deleteModal   = $('delete-modal');
const modalCancelBtn= $('modal-cancel-btn');
const modalConfirmBtn=$('modal-confirm-btn');
const toastContainer= $('toast-container');
const catSuggestions= $('category-suggestions');

/* ── LOCALSTORAGE ───────────────────────────────────────── */
function loadProducts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) { products = []; return; }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('Not an array');
    products = parsed;
  } catch (err) {
    console.warn('ProStock: localStorage recovery triggered.', err.message);
    products = [];
    localStorage.removeItem(STORAGE_KEY);
    showToast('Storage data was corrupted and has been reset.', 'warning');
  }
}

function saveProducts() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
  } catch (err) {
    console.error('ProStock: Failed to save to localStorage.', err);
    showToast('Could not save data. Storage may be full.', 'error');
  }
}

/* ── ID GENERATION ──────────────────────────────────────── */
function generateId() {
  return 'prod_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

/* ── VALIDATION ─────────────────────────────────────────── */
function validateProduct(data) {
  const errors = [];

  if (!data.name || data.name.trim() === '') {
    errors.push('Product name is required.');
  } else if (data.name.trim().length < 2) {
    errors.push('Product name must be at least 2 characters.');
  }

  const price = parseFloat(data.price);
  if (data.price === '' || isNaN(price)) {
    errors.push('Price is required and must be a number.');
  } else if (price <= 0) {
    errors.push('Price must be greater than zero.');
  }

  const qty = parseInt(data.qty, 10);
  if (data.qty === '' || isNaN(qty)) {
    errors.push('Quantity is required and must be a whole number.');
  } else if (qty < 0) {
    errors.push('Quantity cannot be negative.');
  }

  if (!data.category || data.category.trim() === '') {
    errors.push('Category is required.');
  }

  return errors;
}

/* ── FORM HELPERS ───────────────────────────────────────── */
function getFormData() {
  return {
    name:     inputName.value.trim(),
    price:    inputPrice.value.trim(),
    qty:      inputQty.value.trim(),
    category: inputCategory.value.trim(),
    desc:     inputDesc.value.trim(),
  };
}

function resetForm() {
  inputName.value     = '';
  inputPrice.value    = '';
  inputQty.value      = '0';
  inputCategory.value = '';
  inputDesc.value     = '';
  clearFieldErrors();
  hideFormErrors();
}

function clearFieldErrors() {
  [inputName, inputPrice, inputQty, inputCategory, inputDesc].forEach(el => {
    el.classList.remove('field-error');
  });
}

function showFormErrors(errors) {
  formErrors.hidden = false;
  const ul = document.createElement('ul');
  errors.forEach(msg => {
    const li = document.createElement('li');
    li.textContent = msg;
    ul.appendChild(li);
  });
  formErrors.innerHTML = '';
  formErrors.appendChild(ul);

  // Highlight fields
  if (errors.some(e => e.toLowerCase().includes('name')))     inputName.classList.add('field-error');
  if (errors.some(e => e.toLowerCase().includes('price')))    inputPrice.classList.add('field-error');
  if (errors.some(e => e.toLowerCase().includes('quantity'))) inputQty.classList.add('field-error');
  if (errors.some(e => e.toLowerCase().includes('category'))) inputCategory.classList.add('field-error');
}

function hideFormErrors() {
  formErrors.hidden = true;
  formErrors.innerHTML = '';
}

/* ── EDIT MODE ──────────────────────────────────────────── */
function enterEditMode(id) {
  editingId = id;
  const product = products.find(p => p.id === id);
  if (!product) return;

  inputName.value     = product.name;
  inputPrice.value    = product.price;
  inputQty.value      = product.quantity;
  inputCategory.value = product.category;
  inputDesc.value     = product.description || '';

  formTitle.textContent = 'Edit Product';
  submitBtn.textContent = 'Update Product';
  cancelBtn.hidden      = false;
  formPanel.classList.add('edit-mode');
  hideFormErrors();
  clearFieldErrors();

  // Scroll form into view on mobile
  formPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  inputName.focus();
}

function exitEditMode() {
  editingId = null;
  formTitle.textContent = 'Add Product';
  submitBtn.textContent = 'Add Product';
  cancelBtn.hidden      = true;
  formPanel.classList.remove('edit-mode');
  resetForm();
}

/* ── CRUD OPERATIONS ────────────────────────────────────── */
function addProduct(data) {
  const now = new Date().toISOString();
  const product = {
    id:          generateId(),
    name:        data.name,
    price:       parseFloat(data.price),
    quantity:    parseInt(data.qty, 10),
    category:    data.category,
    description: data.desc,
    createdAt:   now,
    updatedAt:   now,
  };
  products.unshift(product);    // newest first
  saveProducts();
  renderAll();
  resetForm();
  showToast(`"${product.name}" added successfully.`, 'success');
}

function updateProduct(data) {
  const idx = products.findIndex(p => p.id === editingId);
  if (idx === -1) {
    showToast('Product not found. Please refresh.', 'error');
    exitEditMode();
    return;
  }
  products[idx] = {
    ...products[idx],
    name:        data.name,
    price:       parseFloat(data.price),
    quantity:    parseInt(data.qty, 10),
    category:    data.category,
    description: data.desc,
    updatedAt:   new Date().toISOString(),
  };
  saveProducts();
  renderAll();
  const name = products[idx].name;
  exitEditMode();
  showToast(`"${name}" updated successfully.`, 'success');
}

function deleteProduct(id) {
  const product = products.find(p => p.id === id);
  if (!product) return;
  const name = product.name;
  products = products.filter(p => p.id !== id);
  saveProducts();
  renderAll();
  showToast(`"${name}" deleted.`, 'info');
}

/* ── SUBMIT HANDLER ─────────────────────────────────────── */
function handleSubmit() {
  clearFieldErrors();
  hideFormErrors();

  const data   = getFormData();
  const errors = validateProduct(data);

  if (errors.length > 0) {
    showFormErrors(errors);
    showToast('Please fix the highlighted errors.', 'error');
    return;
  }

  if (editingId) {
    updateProduct(data);
  } else {
    addProduct(data);
  }
}

/* ── FILTER / SEARCH ────────────────────────────────────── */
function filterProducts() {
  let result = [...products];

  if (searchTerm) {
    const term = searchTerm.toLowerCase();
    result = result.filter(p =>
      p.name.toLowerCase().includes(term) ||
      p.category.toLowerCase().includes(term)
    );
  }

  if (filterCat) {
    result = result.filter(p => p.category === filterCat);
  }

  return result;
}

/* ── RENDER ─────────────────────────────────────────────── */
function renderAll() {
  updateDashboard();
  updateCategoryFilter();
  renderProducts();
}

function updateDashboard() {
  const total = products.length;
  const value = products.reduce((sum, p) => sum + p.price * p.quantity, 0);
  const qty   = products.reduce((sum, p) => sum + p.quantity, 0);
  const cats  = new Set(products.map(p => p.category)).size;

  statProducts.textContent = total;
  statValue.textContent    = '$' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  statQty.textContent      = qty.toLocaleString('en-US');
  statCats.textContent     = cats;
}

function updateCategoryFilter() {
  const cats = [...new Set(products.map(p => p.category))].sort();

  // Update datalist for form suggestions
  catSuggestions.innerHTML = '';
  cats.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    catSuggestions.appendChild(opt);
  });

  // Preserve current selection
  const current = categoryFilter.value;
  categoryFilter.innerHTML = '<option value="">All Categories</option>';
  cats.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    if (c === current) opt.selected = true;
    categoryFilter.appendChild(opt);
  });
}

function renderProducts() {
  const visible = filterProducts();
  const isFiltering = !!(searchTerm || filterCat);

  productTbody.innerHTML = '';

  if (visible.length === 0) {
    productTable.style.display = 'none';
    emptyState.hidden = false;

    if (isFiltering) {
      emptyTitle.textContent = 'No matching products';
      emptyDesc.textContent  = 'Try a different search term or clear the filters.';
    } else {
      emptyTitle.textContent = 'No products yet';
      emptyDesc.textContent  = 'Add your first product using the form on the left.';
    }

    recordsCount.textContent = '';
    clearFiltersBtn.hidden = !isFiltering;
    return;
  }

  productTable.style.display = '';
  emptyState.hidden = true;
  clearFiltersBtn.hidden = !isFiltering;

  visible.forEach((product, idx) => {
    const tr = document.createElement('tr');
    if (product.id === editingId) tr.style.background = '#eef0fd';

    // Row number
    const tdNum = document.createElement('td');
    tdNum.className = 'row-num';
    tdNum.textContent = idx + 1;

    // Product name + description
    const tdProduct = document.createElement('td');
    tdProduct.className = 'td-product';
    const strong = document.createElement('strong');
    strong.textContent = product.name;
    tdProduct.appendChild(strong);
    if (product.description) {
      const span = document.createElement('span');
      span.textContent = product.description.length > 50
        ? product.description.slice(0, 50) + '…'
        : product.description;
      tdProduct.appendChild(span);
    }

    // Category
    const tdCat = document.createElement('td');
    tdCat.className = 'td-category';
    const badge = document.createElement('span');
    badge.className = 'cat-badge';
    badge.textContent = product.category;
    tdCat.appendChild(badge);

    // Price
    const tdPrice = document.createElement('td');
    tdPrice.className = 'td-price';
    tdPrice.textContent = '$' + product.price.toLocaleString('en-US', { minimumFractionDigits: 2 });

    // Quantity
    const tdQty = document.createElement('td');
    tdQty.className = 'td-qty';
    tdQty.textContent = product.quantity.toLocaleString('en-US');

    // Total value
    const tdTotal = document.createElement('td');
    tdTotal.className = 'td-total';
    tdTotal.textContent = '$' + (product.price * product.quantity).toLocaleString('en-US', { minimumFractionDigits: 2 });

    // Date
    const tdDate = document.createElement('td');
    tdDate.className = 'td-date col-date';
    tdDate.textContent = formatDate(product.createdAt);

    // Actions
    const tdActions = document.createElement('td');
    tdActions.className = 'td-actions';

    const editBtn = document.createElement('button');
    editBtn.className = 'btn btn-edit';
    editBtn.textContent = 'Edit';
    editBtn.setAttribute('aria-label', `Edit ${product.name}`);
    editBtn.addEventListener('click', () => enterEditMode(product.id));

    const delBtn = document.createElement('button');
    delBtn.className = 'btn btn-del';
    delBtn.textContent = 'Delete';
    delBtn.setAttribute('aria-label', `Delete ${product.name}`);
    delBtn.addEventListener('click', () => openDeleteModal(product.id));

    tdActions.appendChild(editBtn);
    tdActions.appendChild(delBtn);

    tr.appendChild(tdNum);
    tr.appendChild(tdProduct);
    tr.appendChild(tdCat);
    tr.appendChild(tdPrice);
    tr.appendChild(tdQty);
    tr.appendChild(tdTotal);
    tr.appendChild(tdDate);
    tr.appendChild(tdActions);

    productTbody.appendChild(tr);
  });

  const total = products.length;
  if (isFiltering) {
    recordsCount.textContent = `Showing ${visible.length} of ${total} product${total !== 1 ? 's' : ''}`;
  } else {
    recordsCount.textContent = `${total} product${total !== 1 ? 's' : ''} total`;
  }
}

/* ── DELETE MODAL ───────────────────────────────────────── */
function openDeleteModal(id) {
  deleteTargetId = id;
  deleteModal.hidden = false;
  modalConfirmBtn.focus();
}

function closeDeleteModal() {
  deleteTargetId = null;
  deleteModal.hidden = true;
}

/* ── TOAST ──────────────────────────────────────────────── */
const TOAST_ICONS = {
  success: '✓',
  error:   '✕',
  info:    'ℹ',
  warning: '⚠',
};

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'status');

  const icon = document.createElement('span');
  icon.className = 'toast-icon';
  icon.textContent = TOAST_ICONS[type] || 'ℹ';
  icon.setAttribute('aria-hidden', 'true');

  const text = document.createElement('span');
  text.textContent = message;

  toast.appendChild(icon);
  toast.appendChild(text);
  toastContainer.appendChild(toast);

  const duration = type === 'error' ? 4000 : 3000;

  setTimeout(() => {
    toast.classList.add('toast-out');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, duration);
}

/* ── DATE FORMATTER ─────────────────────────────────────── */
function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ── EVENT LISTENERS ────────────────────────────────────── */

// Form submit
submitBtn.addEventListener('click', handleSubmit);

// Allow Enter key in inputs to submit (except textarea)
[inputName, inputPrice, inputQty, inputCategory].forEach(el => {
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); handleSubmit(); }
  });
});

// Cancel edit
cancelBtn.addEventListener('click', exitEditMode);

// Search — instant, debounced
let searchTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    searchTerm = searchInput.value.trim();
    renderProducts();
  }, 200);
});

// Category filter
categoryFilter.addEventListener('change', () => {
  filterCat = categoryFilter.value;
  renderProducts();
});

// Clear filters
clearFiltersBtn.addEventListener('click', () => {
  searchTerm = '';
  filterCat  = '';
  searchInput.value     = '';
  categoryFilter.value  = '';
  clearFiltersBtn.hidden = true;
  renderProducts();
});

// Delete modal buttons
modalCancelBtn.addEventListener('click', closeDeleteModal);
modalConfirmBtn.addEventListener('click', () => {
  if (deleteTargetId) {
    // If we're editing the product being deleted, exit edit mode
    if (editingId === deleteTargetId) exitEditMode();
    deleteProduct(deleteTargetId);
  }
  closeDeleteModal();
});

// Close modal on overlay click
deleteModal.addEventListener('click', e => {
  if (e.target === deleteModal) closeDeleteModal();
});

// Close modal on Escape
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !deleteModal.hidden) closeDeleteModal();
});

/* ── INIT ───────────────────────────────────────────────── */
(function init() {
  loadProducts();
  renderAll();
})();
