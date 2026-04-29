import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const ADMIN_EMAIL = "admin@gmail.com";

const hasFirebaseConfig = Object.values(firebaseConfig).every(
  (value) => typeof value === "string" && value.trim() !== "" && !value.startsWith("PASTE_YOUR_")
);

let app = null;
let auth = null;
let db = null;

if (hasFirebaseConfig) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

let books = [];
let members = [];
let issuedBooks = [];
let requests = [];
let currentUser = null;
let currentProfile = null;
let currentFilters = {
  search: "",
  category: "All",
  availability: "All"
};
const activeUnsubscribers = [];

const elements = {
  navToggle: document.getElementById("navToggle"),
  navLinks: document.getElementById("navLinks"),
  featuredBooks: document.getElementById("featuredBooks"),
  bookGrid: document.getElementById("bookGrid"),
  searchInput: document.getElementById("searchInput"),
  categoryFilter: document.getElementById("categoryFilter"),
  availabilityFilter: document.getElementById("availabilityFilter"),
  catalogueCount: document.getElementById("catalogueCount"),
  heroSearchForm: document.getElementById("heroSearchForm"),
  heroSearchInput: document.getElementById("heroSearchInput"),
  featuredSection: document.getElementById("featuredSection"),
  navHomeLink: document.getElementById("navHomeLink"),
  navAboutLink: document.getElementById("navAboutLink"),
  navCatalogueLink: document.getElementById("navCatalogueLink"),
  appLogoutBtn: document.getElementById("appLogoutBtn"),
  memberWelcome: document.getElementById("memberWelcome"),
  borrowedCount: document.getElementById("borrowedCount"),
  dueSoonCount: document.getElementById("dueSoonCount"),
  memberBorrowedBooks: document.getElementById("memberBorrowedBooks"),
  memberRequests: document.getElementById("memberRequests"),
  bookRequestInput: document.getElementById("bookRequestInput"),
  requestBookBtn: document.getElementById("requestBookBtn"),
  addBookBtn: document.getElementById("addBookBtn"),
  bookModal: document.getElementById("bookModal"),
  modalBackdrop: document.getElementById("modalBackdrop"),
  closeModalBtn: document.getElementById("closeModalBtn"),
  modalTitle: document.getElementById("modalTitle"),
  bookForm: document.getElementById("bookForm"),
  bookEditId: document.getElementById("bookEditId"),
  bookTitle: document.getElementById("bookTitle"),
  bookAuthor: document.getElementById("bookAuthor"),
  bookCategory: document.getElementById("bookCategory"),
  bookCode: document.getElementById("bookCode"),
  bookCoverFile: document.getElementById("bookCoverFile"),
  bookQuantity: document.getElementById("bookQuantity"),
  bookDescription: document.getElementById("bookDescription"),
  adminBookList: document.getElementById("adminBookList"),
  adminBookCount: document.getElementById("adminBookCount"),
  issueForm: document.getElementById("issueForm"),
  issueBookSelect: document.getElementById("issueBookSelect"),
  issueMemberSelect: document.getElementById("issueMemberSelect"),
  dueDateInput: document.getElementById("dueDateInput"),
  issuedBooksList: document.getElementById("issuedBooksList"),
  adminRequestList: document.getElementById("adminRequestList"),
  requestCount: document.getElementById("requestCount"),
  adminActions: document.getElementById("adminActions"),
  adminGrid: document.getElementById("adminGrid"),
  adminAccessMessage: document.getElementById("adminAccessMessage"),
  userLoginForm: document.getElementById("userLoginForm"),
  userRegisterForm: document.getElementById("userRegisterForm"),
  adminLoginForm: document.getElementById("adminLoginForm"),
  toast: document.getElementById("toast")
};

bindEvents();
initializePage();

function bindEvents() {
  if (elements.navToggle) {
    elements.navToggle.addEventListener("click", () => {
      elements.navLinks.classList.toggle("show");
    });
  }

  if (elements.heroSearchForm) {
    elements.heroSearchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      currentFilters.search = elements.heroSearchInput.value.trim();
      if (elements.searchInput) {
        elements.searchInput.value = currentFilters.search;
      }
      renderBooks();
      document.getElementById("catalogue")?.scrollIntoView({ behavior: "smooth" });
    });
  }

  if (elements.searchInput) {
    elements.searchInput.addEventListener("input", (event) => {
      currentFilters.search = event.target.value.trim();
      renderBooks();
    });
  }

  if (elements.categoryFilter) {
    elements.categoryFilter.addEventListener("change", (event) => {
      currentFilters.category = event.target.value;
      renderBooks();
    });
  }

  if (elements.availabilityFilter) {
    elements.availabilityFilter.addEventListener("change", (event) => {
      currentFilters.availability = event.target.value;
      renderBooks();
    });
  }

  if (elements.userLoginForm) {
    elements.userLoginForm.addEventListener("submit", handleUserLogin);
  }

  if (elements.userRegisterForm) {
    elements.userRegisterForm.addEventListener("submit", handleUserRegister);
  }

  if (elements.adminLoginForm) {
    elements.adminLoginForm.addEventListener("submit", handleAdminLogin);
  }

  if (elements.appLogoutBtn) {
    elements.appLogoutBtn.addEventListener("click", handleLogout);
  }

  if (elements.requestBookBtn) {
    elements.requestBookBtn.addEventListener("click", handleBookRequest);
  }

  if (elements.addBookBtn) {
    elements.addBookBtn.addEventListener("click", () => openBookModal());
  }

  if (elements.closeModalBtn) {
    elements.closeModalBtn.addEventListener("click", closeBookModal);
  }

  if (elements.modalBackdrop) {
    elements.modalBackdrop.addEventListener("click", closeBookModal);
  }

  if (elements.bookForm) {
    elements.bookForm.addEventListener("submit", handleBookFormSubmit);
  }

  if (elements.issueForm) {
    elements.issueForm.addEventListener("submit", handleIssueBook);
  }

  document.addEventListener("click", handleDelegatedActions);
}

function initializePage() {
  if (!hasFirebaseConfig) {
    renderConfigRequiredState();
    return;
  }

  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    currentProfile = user ? await fetchUserProfile(user.uid) : null;
    routeByAuthState();

    if (isAppPage()) {
      resetLiveData();
      startPublicListeners();
      if (currentProfile?.role === "member") {
        startMemberListeners();
      }
      if (currentUser?.email?.toLowerCase() === ADMIN_EMAIL) {
        startAdminListeners();
      }
      renderAll();
    } else {
      renderLoginPage();
    }
  });
}

function isAppPage() {
  return Boolean(elements.bookGrid);
}

function renderConfigRequiredState() {
  showToast("Add your Firebase project keys in firebase-config.js to enable the app.");

  if (elements.featuredBooks) {
    elements.featuredBooks.innerHTML = `<div class="empty-state">Firebase is not configured yet. Update <strong>firebase-config.js</strong> with your project credentials.</div>`;
  }

  if (elements.bookGrid) {
    elements.bookGrid.innerHTML = `<div class="empty-state">Firebase is not configured yet. Update <strong>firebase-config.js</strong> with your project credentials.</div>`;
  }
}

function routeByAuthState() {
  const path = window.location.pathname.toLowerCase();
  const onLoginPage =
    path.endsWith("/member-login.html") ||
    path.endsWith("\\member-login.html") ||
    path.endsWith("/admin-login.html") ||
    path.endsWith("\\admin-login.html") ||
    path.endsWith("/index.html") ||
    path.endsWith("\\index.html") ||
    path === "/";
  const onAppPage = path.endsWith("/app.html") || path.endsWith("\\app.html");

  if (!currentUser && onAppPage) {
    window.location.href = "index.html";
    return;
  }

  if (!currentUser || !currentProfile) {
    if (currentUser?.email?.toLowerCase() === ADMIN_EMAIL && onLoginPage) {
      window.location.href = "app.html#admin";
    }
    return;
  }

  if (onLoginPage && currentProfile.role === "member") {
    window.location.href = "app.html#member";
  }

  if (onLoginPage && currentUser?.email?.toLowerCase() === ADMIN_EMAIL) {
    window.location.href = "app.html#admin";
  }
}

async function fetchUserProfile(uid) {
  try {
    const snapshot = await getDoc(doc(db, "users", uid));
    return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
  } catch (error) {
    console.error(error);
    showToast("Unable to load the user profile.");
    return null;
  }
}

function resetLiveData() {
  while (activeUnsubscribers.length) {
    const unsubscribe = activeUnsubscribers.pop();
    unsubscribe();
  }

  books = [];
  members = [];
  issuedBooks = [];
  requests = [];
}

function startPublicListeners() {
  const booksQuery = query(collection(db, "books"), orderBy("title"));
  activeUnsubscribers.push(onSnapshot(booksQuery, (snapshot) => {
    books = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));
    renderFeaturedBooks();
    populateCategoryFilter();
    renderBooks();
    renderIssuePanel();
    renderAdminBooks();
  }));
}

function startMemberListeners() {
  const issuedQuery = query(collection(db, "issuedBooks"), where("memberId", "==", currentUser.uid));
  const requestQuery = query(collection(db, "requests"), where("memberId", "==", currentUser.uid));

  activeUnsubscribers.push(onSnapshot(issuedQuery, (snapshot) => {
    issuedBooks = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));
    renderMemberDashboard();
  }));

  activeUnsubscribers.push(onSnapshot(requestQuery, (snapshot) => {
    requests = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));
    renderMemberDashboard();
  }));
}

function startAdminListeners() {
  const membersQuery = query(collection(db, "users"), where("role", "==", "member"));
  const issuedQuery = query(collection(db, "issuedBooks"));
  const requestQuery = query(collection(db, "requests"));

  activeUnsubscribers.push(onSnapshot(membersQuery, (snapshot) => {
    members = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));
    renderIssuePanel();
  }));

  activeUnsubscribers.push(onSnapshot(issuedQuery, (snapshot) => {
    issuedBooks = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));
    renderIssuePanel();
    renderAdminBooks();
  }));

  activeUnsubscribers.push(onSnapshot(requestQuery, (snapshot) => {
    requests = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));
    renderMemberDashboard();
    renderAdminRequests();
  }));
}

function renderAll() {
  renderFeaturedBooks();
  populateCategoryFilter();
  renderBooks();
  renderRoleSections();
  renderMemberDashboard();
  renderAdminAccess();
  renderAdminBooks();
  renderIssuePanel();
  renderAdminRequests();
}

function renderLoginPage() {
  if (!elements.toast || (!currentProfile && currentUser?.email?.toLowerCase() !== ADMIN_EMAIL)) {
    return;
  }

  const roleLabel = currentUser?.email?.toLowerCase() === ADMIN_EMAIL ? "admin" : currentProfile.role;
  showToast(`Signed in as ${roleLabel}. Redirecting to your dashboard.`);
}

function renderFeaturedBooks() {
  if (!elements.featuredBooks) {
    return;
  }

  if (!books.length) {
    elements.featuredBooks.innerHTML = `<div class="empty-state">No featured books yet. Add books from the admin dashboard.</div>`;
    return;
  }

  elements.featuredBooks.innerHTML = books.slice(0, 4).map((book) => `
    <article class="featured-card">
      <img src="${book.cover || "https://via.placeholder.com/600x800?text=Book+Cover"}" alt="${escapeHtml(book.title)}">
      <div class="featured-card-content">
        <span class="tag">${escapeHtml(book.category || "General")}</span>
        <h3>${escapeHtml(book.title)}</h3>
        <p>${escapeHtml(book.author)}</p>
      </div>
    </article>
  `).join("");
}

function populateCategoryFilter() {
  if (!elements.categoryFilter) {
    return;
  }

  const categories = ["All", ...new Set(books.map((book) => book.category).filter(Boolean))];
  elements.categoryFilter.innerHTML = categories
    .map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`)
    .join("");
  elements.categoryFilter.value = currentFilters.category;
}

function getFilteredBooks() {
  return books.filter((book) => {
    const title = (book.title || "").toLowerCase();
    const author = (book.author || "").toLowerCase();
    const search = currentFilters.search.toLowerCase();
    const matchesSearch = title.includes(search) || author.includes(search);
    const matchesCategory = currentFilters.category === "All" || book.category === currentFilters.category;
    const matchesAvailability =
      currentFilters.availability === "All" ||
      getBookStatus(book) === currentFilters.availability;
    return matchesSearch && matchesCategory && matchesAvailability;
  });
}

function renderBooks() {
  if (!elements.bookGrid) {
    return;
  }

  const filteredBooks = getFilteredBooks();
  elements.catalogueCount.textContent = `${filteredBooks.length} books found`;

  if (!filteredBooks.length) {
    elements.bookGrid.innerHTML = `<div class="empty-state">No books found in the catalogue.</div>`;
    return;
  }

  elements.bookGrid.innerHTML = filteredBooks.map((book) => `
    <article class="book-card">
      <img src="${book.cover || "https://via.placeholder.com/600x800?text=Book+Cover"}" alt="${escapeHtml(book.title)}">
      <div class="book-card-content">
        <div class="book-meta">
          <span class="tag">${escapeHtml(book.category || "General")}</span>
          <span class="status-pill ${getBookStatus(book).toLowerCase()}">${escapeHtml(getBookStatus(book))}</span>
        </div>
        <h3>${escapeHtml(book.title)}</h3>
        <p><strong>Author:</strong> ${escapeHtml(book.author)}</p>
        <p><strong>Book ID:</strong> ${escapeHtml(book.bookCode || book.id)}</p>
        <p><strong>Copies:</strong> ${getAvailableCopies(book)} available of ${getTotalCopies(book)}</p>
        <p>${escapeHtml(book.description || "No description available.")}</p>
      </div>
    </article>
  `).join("");
}

async function handleUserLogin(event) {
  event.preventDefault();
  if (!hasFirebaseConfig) {
    showToast("Firebase config is missing.");
    return;
  }

  const email = document.getElementById("userLoginEmail").value.trim().toLowerCase();
  const password = document.getElementById("userLoginPassword").value.trim();

  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    const profile = await fetchUserProfile(credential.user.uid);
    if (profile?.role !== "member") {
      await signOut(auth);
      showToast("This account is not registered as a member.");
      return;
    }

    showToast("Member login successful.");
    window.location.href = "app.html#member";
  } catch (error) {
    showToast(getReadableError(error));
  }
}

async function handleUserRegister(event) {
  event.preventDefault();
  if (!hasFirebaseConfig) {
    showToast("Firebase config is missing.");
    return;
  }

  const name = document.getElementById("userRegisterName").value.trim();
  const email = document.getElementById("userRegisterEmail").value.trim().toLowerCase();
  const password = document.getElementById("userRegisterPassword").value.trim();

  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    await setDoc(doc(db, "users", credential.user.uid), {
      name,
      email,
      role: "member"
    });
    showToast("Registration successful.");
    window.location.href = "app.html#member";
  } catch (error) {
    showToast(getReadableError(error));
  }
}

async function handleAdminLogin(event) {
  event.preventDefault();
  if (!hasFirebaseConfig) {
    showToast("Firebase config is missing.");
    return;
  }

  const email = document.getElementById("adminLoginEmail").value.trim().toLowerCase();
  const password = document.getElementById("adminLoginPassword").value.trim();

  if (email !== ADMIN_EMAIL) {
    showToast("Only admin@gmail.com is allowed for admin login.");
    return;
  }

  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    if (credential.user.email?.toLowerCase() !== ADMIN_EMAIL) {
      await signOut(auth);
      showToast("This account does not have admin access.");
      return;
    }

    showToast("Admin login successful.");
    window.location.href = "app.html#admin";
  } catch (error) {
    showToast(getReadableError(error));
  }
}

async function handleLogout() {
  if (!auth) {
    return;
  }

  try {
    await signOut(auth);
    showToast("Logged out successfully.");
    window.location.href = "index.html";
  } catch (error) {
    showToast(getReadableError(error));
  }
}

function renderRoleSections() {
  const isUser = currentProfile?.role === "member";
  const isAdmin = currentUser?.email?.toLowerCase() === ADMIN_EMAIL;
  const homeSection = document.getElementById("home");
  const aboutSection = document.getElementById("about");
  const catalogueSection = document.getElementById("catalogue");
  const memberSection = document.getElementById("member");
  const adminSection = document.getElementById("admin");

  if (homeSection) {
    homeSection.classList.toggle("hidden", isAdmin);
  }

  if (elements.featuredSection) {
    elements.featuredSection.classList.toggle("hidden", isAdmin);
  }

  if (aboutSection) {
    aboutSection.classList.toggle("hidden", isAdmin);
  }

  if (catalogueSection) {
    catalogueSection.classList.toggle("hidden", isAdmin);
  }

  if (memberSection) {
    memberSection.classList.toggle("hidden", !isUser);
  }

  if (adminSection) {
    adminSection.classList.toggle("hidden", !isAdmin);
  }

  if (elements.appLogoutBtn) {
    elements.appLogoutBtn.classList.toggle("hidden", !(isUser || isAdmin));
  }

  if (elements.navHomeLink) {
    elements.navHomeLink.classList.toggle("hidden", isAdmin);
  }

  if (elements.navAboutLink) {
    elements.navAboutLink.classList.toggle("hidden", isAdmin);
  }

  if (elements.navCatalogueLink) {
    elements.navCatalogueLink.classList.toggle("hidden", isAdmin);
  }
}

function renderMemberDashboard() {
  if (!elements.memberWelcome) {
    return;
  }

  if (currentProfile?.role !== "member") {
    elements.memberWelcome.textContent = "Please login as a member to view your borrowed books.";
    elements.borrowedCount.textContent = "0";
    elements.dueSoonCount.textContent = "0";
    elements.memberBorrowedBooks.className = "table-list empty-state";
    elements.memberBorrowedBooks.textContent = "No active member session.";
    elements.memberRequests.className = "table-list empty-state";
    elements.memberRequests.textContent = "No requests yet.";
    return;
  }

  const borrowed = issuedBooks.map((entry) => ({
    ...entry,
    book: books.find((book) => book.id === entry.bookId)
  })).filter((entry) => entry.book);

  const today = new Date();
  const dueSoon = borrowed.filter((entry) => {
    const diffTime = new Date(entry.dueDate) - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays <= 3;
  });

  elements.memberWelcome.textContent = `Welcome back, ${currentProfile.name || currentUser.email}.`;
  elements.borrowedCount.textContent = String(borrowed.length);
  elements.dueSoonCount.textContent = String(dueSoon.length);

  if (borrowed.length) {
    elements.memberBorrowedBooks.className = "table-list";
    elements.memberBorrowedBooks.innerHTML = borrowed.map((entry) => `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(entry.book.title)}</strong>
          <p>${escapeHtml(entry.book.author)}</p>
          <small>Due date: ${formatDate(entry.dueDate)}</small>
        </div>
        <span class="status-pill ${new Date(entry.dueDate) < today ? "issued" : "available"}">
          ${new Date(entry.dueDate) < today ? "Overdue" : "Borrowed"}
        </span>
      </div>
    `).join("");
  } else {
    elements.memberBorrowedBooks.className = "table-list empty-state";
    elements.memberBorrowedBooks.textContent = "No borrowed books yet.";
  }

  if (requests.length) {
    elements.memberRequests.className = "table-list";
    elements.memberRequests.innerHTML = requests.map((request) => `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(request.bookTitle)}</strong>
          <small>Status: ${escapeHtml(request.status || "Pending")}${request.returnDate ? ` • Return date: ${formatDate(request.returnDate)}` : ""}</small>
        </div>
      </div>
    `).join("");
  } else {
    elements.memberRequests.className = "table-list empty-state";
    elements.memberRequests.textContent = "No requests yet.";
  }
}

async function handleBookRequest() {
  if (currentProfile?.role !== "member") {
    showToast("Please login as a member to request a book.");
    return;
  }

  const requestTitle = elements.bookRequestInput.value.trim();
  if (!requestTitle) {
    showToast("Enter a book title to request.");
    return;
  }

  try {
    await addDoc(collection(db, "requests"), {
      memberId: currentUser.uid,
      bookTitle: requestTitle,
      status: "Pending",
      returnDate: "",
      createdAt: serverTimestamp()
    });
    elements.bookRequestInput.value = "";
    showToast("Book request submitted.");
  } catch (error) {
    showToast(getReadableError(error));
  }
}

function renderAdminAccess() {
  if (!elements.adminGrid || !elements.adminAccessMessage || !elements.adminActions) {
    return;
  }

  const isAdmin = currentUser?.email?.toLowerCase() === ADMIN_EMAIL;
  elements.adminGrid.classList.toggle("hidden", !isAdmin);
  elements.adminActions.classList.toggle("hidden", !isAdmin);
  elements.adminAccessMessage.classList.toggle("hidden", isAdmin);
}

function openBookModal(bookId = null) {
  if (currentUser?.email?.toLowerCase() !== ADMIN_EMAIL) {
    showToast("Admin login required.");
    return;
  }

  const book = books.find((item) => item.id === bookId);
  elements.bookForm.reset();
  elements.bookEditId.value = "";

  if (book) {
    elements.modalTitle.textContent = "Edit Book";
    elements.bookEditId.value = String(book.id);
    elements.bookTitle.value = book.title || "";
    elements.bookAuthor.value = book.author || "";
    elements.bookCategory.value = book.category || "";
    elements.bookCode.value = book.bookCode || "";
    elements.bookQuantity.value = String(getTotalCopies(book));
    elements.bookDescription.value = book.description || "";
  } else {
    elements.modalTitle.textContent = "Add New Book";
  }

  elements.bookModal.classList.remove("hidden");
}

function closeBookModal() {
  elements.bookModal?.classList.add("hidden");
}

async function handleBookFormSubmit(event) {
  event.preventDefault();

  if (currentUser?.email?.toLowerCase() !== ADMIN_EMAIL) {
    showToast("Admin login required.");
    return;
  }

  const editId = elements.bookEditId.value.trim();
  const quantity = Number(elements.bookQuantity.value);
  const coverFile = elements.bookCoverFile.files?.[0];

  if (!coverFile && !editId) {
    showToast("Please upload a book cover image.");
    return;
  }

  let coverUrl = "";
  if (coverFile) {
    try {
      coverUrl = await readImageAsDataUrl(coverFile);
    } catch (error) {
      showToast(getReadableError(error));
      return;
    }
  }

  const existingBook = editId ? books.find((item) => item.id === editId) : null;
  const issuedCount = existingBook ? Math.max(0, getTotalCopies(existingBook) - getAvailableCopies(existingBook)) : 0;
  const nextAvailableCopies = Math.max(0, quantity - issuedCount);

  const payload = {
    title: elements.bookTitle.value.trim(),
    author: elements.bookAuthor.value.trim(),
    category: elements.bookCategory.value.trim(),
    bookCode: elements.bookCode.value.trim(),
    cover: coverUrl || existingBook?.cover || "",
    description: elements.bookDescription.value.trim(),
    totalCopies: quantity,
    availableCopies: nextAvailableCopies,
    status: nextAvailableCopies > 0 ? "Available" : "Issued"
  };

  try {
    if (editId) {
      await updateDoc(doc(db, "books", editId), payload);
      showToast("Book updated successfully.");
    } else {
      await addDoc(collection(db, "books"), payload);
      showToast("New book added to the catalogue.");
    }

    closeBookModal();
  } catch (error) {
    showToast(getReadableError(error));
  }
}

function handleDelegatedActions(event) {
  const deleteButton = event.target.closest("[data-action='delete-book']");
  const returnButton = event.target.closest("[data-action='return-book']");
  const approveButton = event.target.closest("[data-action='approve-request']");
  const rejectButton = event.target.closest("[data-action='reject-request']");
  const issueRequestButton = event.target.closest("[data-action='issue-request']");

  if (deleteButton) {
    deleteBook(deleteButton.dataset.id);
  }

  if (returnButton) {
    returnBook(returnButton.dataset.issueId, returnButton.dataset.bookId);
  }

  if (approveButton) {
    updateRequestStatus(approveButton.dataset.requestId, "Approved");
  }

  if (rejectButton) {
    updateRequestStatus(rejectButton.dataset.requestId, "Rejected");
  }

  if (issueRequestButton) {
    issueRequestedBook(issueRequestButton.dataset.requestId);
  }
}

async function deleteBook(bookId) {
  if (currentUser?.email?.toLowerCase() !== ADMIN_EMAIL) {
    showToast("Admin login required.");
    return;
  }

  const isIssued = issuedBooks.some((entry) => entry.bookId === bookId);
  if (isIssued) {
    showToast("Return the book before deleting it.");
    return;
  }

  try {
    await deleteDoc(doc(db, "books", bookId));
    showToast("Book deleted successfully.");
  } catch (error) {
    showToast(getReadableError(error));
  }
}

function renderAdminBooks() {
  if (!elements.adminBookList) {
    return;
  }

  elements.adminBookCount.textContent = `${books.length} Books`;

  if (!books.length) {
    elements.adminBookList.innerHTML = `<div class="empty-state">No books added yet.</div>`;
    return;
  }

  elements.adminBookList.innerHTML = books.map((book) => `
    <div class="list-item">
      <div>
        <strong>${escapeHtml(book.title)}</strong>
        <p>${escapeHtml(book.author)} • ${escapeHtml(book.category || "General")}</p>
        <small>${escapeHtml(book.bookCode || book.id)} • ${getAvailableCopies(book)}/${getTotalCopies(book)} available</small>
      </div>
      <div class="list-actions">
        <button class="action-btn danger" data-action="delete-book" data-id="${book.id}">Delete</button>
      </div>
    </div>
  `).join("");
}

function renderIssuePanel() {
  if (!elements.issueBookSelect || !elements.issueMemberSelect || !elements.issuedBooksList) {
    return;
  }

  const availableBooks = books.filter((book) => getAvailableCopies(book) > 0);
  elements.issueBookSelect.innerHTML = availableBooks.length
    ? `<option value="">Select Book</option>${availableBooks.map((book) => `
      <option value="${book.id}">${escapeHtml(book.title)} (${getAvailableCopies(book)} available)</option>
    `).join("")}`
    : `<option value="">No available books</option>`;

  elements.issueMemberSelect.innerHTML = members.length
    ? `<option value="">Select Member</option>${members.map((member) => `
      <option value="${member.id}">${escapeHtml(member.name || member.email)}</option>
    `).join("")}`
    : `<option value="">No members available</option>`;

  if (!issuedBooks.length) {
    elements.issuedBooksList.innerHTML = `<div class="empty-state">No books are currently issued.</div>`;
    return;
  }

  elements.issuedBooksList.innerHTML = issuedBooks.map((entry) => {
    const member = members.find((item) => item.id === entry.memberId);
    const book = books.find((item) => item.id === entry.bookId);

    if (!member || !book) {
      return "";
    }

    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(book.title)}</strong>
          <p>Borrowed by ${escapeHtml(member.name || member.email)}</p>
          <small>Return date: ${formatDate(entry.dueDate)}</small>
        </div>
        <button class="action-btn" data-action="return-book" data-issue-id="${entry.id}" data-book-id="${entry.bookId}">
          Return
        </button>
      </div>
    `;
  }).join("");
}

function renderAdminRequests() {
  if (!elements.adminRequestList || !elements.requestCount) {
    return;
  }

  elements.requestCount.textContent = `${requests.length} Requests`;

  if (!requests.length) {
    elements.adminRequestList.innerHTML = `<div class="empty-state">No member book requests yet.</div>`;
    return;
  }

  const sortedRequests = [...requests].sort((a, b) => {
    const aTime = a.createdAt?.seconds || 0;
    const bTime = b.createdAt?.seconds || 0;
    return bTime - aTime;
  });

  elements.adminRequestList.innerHTML = sortedRequests.map((request) => {
    const requester = members.find((member) => member.id === request.memberId);
    const matchingBook = books.find((book) =>
      getAvailableCopies(book) > 0 &&
      (book.title || "").trim().toLowerCase() === (request.bookTitle || "").trim().toLowerCase()
    );

    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(request.bookTitle)}</strong>
          <p>${escapeHtml(requester?.name || requester?.email || request.memberId)}</p>
          <small>Status: ${escapeHtml(request.status || "Pending")}${request.returnDate ? ` • Return date: ${formatDate(request.returnDate)}` : ""}</small>
        </div>
        <div class="request-actions">
          <input type="date" data-request-due-date="${request.id}">
          <div class="list-actions">
            <button class="action-btn" data-action="approve-request" data-request-id="${request.id}">Approve</button>
            <button class="action-btn danger" data-action="reject-request" data-request-id="${request.id}">Reject</button>
            <button class="action-btn" data-action="issue-request" data-request-id="${request.id}" ${matchingBook ? "" : "disabled"}>
              ${matchingBook ? "Issue Requested" : "No Match"}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

async function handleIssueBook(event) {
  event.preventDefault();

  if (currentUser?.email?.toLowerCase() !== ADMIN_EMAIL) {
    showToast("Admin login required.");
    return;
  }

  const bookId = elements.issueBookSelect.value;
  const memberId = elements.issueMemberSelect.value;
  const dueDate = elements.dueDateInput.value;

  if (!bookId || !memberId || !dueDate) {
    showToast("Select a book, member, and due date.");
    return;
  }

  const book = books.find((item) => item.id === bookId);
  const member = members.find((item) => item.id === memberId);
  if (!book || !member || getAvailableCopies(book) <= 0) {
    showToast("This book cannot be issued right now.");
    return;
  }

  try {
    await addDoc(collection(db, "issuedBooks"), {
      bookId,
      memberId,
      issueDate: new Date().toISOString().slice(0, 10),
      dueDate,
      status: "issued"
    });
    const nextAvailableCopies = Math.max(0, getAvailableCopies(book) - 1);
    await updateDoc(doc(db, "books", bookId), {
      availableCopies: nextAvailableCopies,
      status: nextAvailableCopies > 0 ? "Available" : "Issued"
    });
    await syncMatchingRequestsOnIssue(memberId, book, dueDate);
    elements.issueForm.reset();
    showToast(`"${book.title}" issued to ${member.name || member.email}.`);
  } catch (error) {
    showToast(getReadableError(error));
  }
}

async function returnBook(issueId, bookId) {
  if (currentUser?.email?.toLowerCase() !== ADMIN_EMAIL) {
    showToast("Admin login required.");
    return;
  }

  try {
    const issuedEntry = issuedBooks.find((item) => item.id === issueId);
    const book = books.find((item) => item.id === bookId);

    await deleteDoc(doc(db, "issuedBooks", issueId));
    const nextAvailableCopies = Math.min(getTotalCopies(book), getAvailableCopies(book) + 1);
    await updateDoc(doc(db, "books", bookId), {
      availableCopies: nextAvailableCopies,
      status: nextAvailableCopies > 0 ? "Available" : "Issued"
    });
    await clearIssuedRequestsAfterReturn(issuedEntry, book);
    showToast("Book returned successfully.");
  } catch (error) {
    showToast(getReadableError(error));
  }
}

async function updateRequestStatus(requestId, status) {
  if (currentUser?.email?.toLowerCase() !== ADMIN_EMAIL) {
    showToast("Admin login required.");
    return;
  }

  try {
    await updateDoc(doc(db, "requests", requestId), { status });
    showToast(`Request marked as ${status.toLowerCase()}.`);
  } catch (error) {
    showToast(getReadableError(error));
  }
}

async function issueRequestedBook(requestId) {
  if (currentUser?.email?.toLowerCase() !== ADMIN_EMAIL) {
    showToast("Admin login required.");
    return;
  }

  const request = requests.find((item) => item.id === requestId);
  if (!request) {
    showToast("Request not found.");
    return;
  }

  const dueDateInput = document.querySelector(`[data-request-due-date="${requestId}"]`);
  const dueDate = dueDateInput?.value;
  if (!dueDate) {
    showToast("Select a return date before issuing the requested book.");
    return;
  }

  const matchingBook = books.find((book) =>
    getAvailableCopies(book) > 0 &&
    (book.title || "").trim().toLowerCase() === (request.bookTitle || "").trim().toLowerCase()
  );

  if (!matchingBook) {
    showToast("No matching available book found for this request.");
    return;
  }

  try {
    await addDoc(collection(db, "issuedBooks"), {
      bookId: matchingBook.id,
      memberId: request.memberId,
      issueDate: new Date().toISOString().slice(0, 10),
      dueDate,
      status: "issued"
    });
    const nextAvailableCopies = Math.max(0, getAvailableCopies(matchingBook) - 1);
    await updateDoc(doc(db, "books", matchingBook.id), {
      availableCopies: nextAvailableCopies,
      status: nextAvailableCopies > 0 ? "Available" : "Issued"
    });
    await updateDoc(doc(db, "requests", requestId), {
      status: "Issued",
      returnDate: dueDate
    });
    showToast(`Requested book issued: "${matchingBook.title}".`);
  } catch (error) {
    showToast(getReadableError(error));
  }
}

async function syncMatchingRequestsOnIssue(memberId, book, dueDate) {
  const matchingRequests = requests.filter((request) =>
    request.memberId === memberId &&
    (request.bookTitle || "").trim().toLowerCase() === (book.title || "").trim().toLowerCase() &&
    (request.status || "Pending") !== "Issued"
  );

  await Promise.all(matchingRequests.map((request) =>
    updateDoc(doc(db, "requests", request.id), {
      status: "Issued",
      returnDate: dueDate
    })
  ));
}

async function clearIssuedRequestsAfterReturn(issuedEntry, book) {
  if (!issuedEntry || !book) {
    return;
  }

  const matchingRequests = requests.filter((request) =>
    request.memberId === issuedEntry.memberId &&
    (request.bookTitle || "").trim().toLowerCase() === (book.title || "").trim().toLowerCase() &&
    (request.status || "") === "Issued"
  );

  await Promise.all(matchingRequests.map((request) =>
    deleteDoc(doc(db, "requests", request.id))
  ));
}

function formatDate(dateString) {
  return new Date(dateString).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

async function readImageAsDataUrl(file) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please upload a valid image file.");
  }

  if (file.size > 700 * 1024) {
    throw new Error("Please upload an image smaller than 700 KB.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read the selected image file."));
    reader.readAsDataURL(file);
  });
}

function getTotalCopies(book) {
  return Number(book?.totalCopies ?? 1);
}

function getAvailableCopies(book) {
  const fallback = Number(book?.status === "Issued" ? 0 : book?.totalCopies ?? 1);
  return Number(book?.availableCopies ?? fallback);
}

function getBookStatus(book) {
  return getAvailableCopies(book) > 0 ? "Available" : "Issued";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getReadableError(error) {
  const code = error?.code || "";
  if (code.includes("invalid-credential")) {
    return "Invalid email or password.";
  }
  if (code.includes("email-already-in-use")) {
    return "This email is already registered.";
  }
  if (code.includes("weak-password")) {
    return "Password should be at least 6 characters.";
  }
  if (code.includes("permission-denied")) {
    return "Permission denied. Check Firestore rules and user role.";
  }
  return error?.message || "Something went wrong. Please try again.";
}

function showToast(message) {
  if (!elements.toast) {
    return;
  }

  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  clearTimeout(showToast.timeoutId);
  showToast.timeoutId = setTimeout(() => {
    elements.toast.classList.remove("show");
  }, 3200);
}
