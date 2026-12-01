// Module d'authentification et base de données Firebase / Mock
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
  getAuth, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
  getFirestore, 
  doc, 
  setDoc, 
  getDoc, 
  updateDoc,
  deleteDoc,
  increment,
  arrayUnion,
  collection,  
  addDoc, 
  query, 
  where, 
  getDocs,
  orderBy,
  serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const config = window.FIREBASE_CONFIG || {};
const isConfigValid = config.apiKey && config.apiKey !== "VOTRE_API_KEY";

let app, auth, db;
if (isConfigValid) {
  try {
    app = initializeApp(config);
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (err) {
    console.warn("Échec d'initialisation Firebase, basculement en mode local :", err);
  }
}

// Configuration Administrateur (tolérant avec ou sans point dans l'adresse Gmail)
const ADMIN_EMAILS = [
  "roman.ferriere4@gmail.com",
  "romanferriere4@gmail.com"
];

function isAdminUser(user) {
  if (!user || !user.email) return false;
  const userEmail = user.email.trim().toLowerCase();
  // Les adresses Gmail ignorent les points avant l'arobase
  const normalizedUserEmail = userEmail.replace(/\.(?=.*@)/g, '');
  return ADMIN_EMAILS.some(adminEmail => {
    const normalizedAdmin = adminEmail.toLowerCase().replace(/\.(?=.*@)/g, '');
    return userEmail === adminEmail.toLowerCase() || normalizedUserEmail === normalizedAdmin;
  });
}
window.isAdminUser = isAdminUser;

// Gestion Abonnements (Follow / Unfollow créateurs)
function getFollowedUsers() {
  try {
    return JSON.parse(localStorage.getItem('fxlab_following')) || [];
  } catch {
    return [];
  }
}

function toggleFollowUser(targetUid, targetName, btn, targetPhoto) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  let following = getFollowedUsers();
  const index = following.findIndex(f => f.uid === targetUid);
  let isNowFollowing = false;

  if (index >= 0) {
    following.splice(index, 1);
    isNowFollowing = false;
  } else {
    if (currentUser && currentUser.uid === targetUid) {
      if (window.showToast) window.showToast("Vous ne pouvez pas vous abonner à votre propre compte.");
      return;
    }
    following.push({
      uid: targetUid,
      name: targetName || 'Créateur',
      photoURL: targetPhoto || '',
      followedAt: new Date().toISOString()
    });
    isNowFollowing = true;
  }

  localStorage.setItem('fxlab_following', JSON.stringify(following));

  if (db && currentUser) {
    setDoc(doc(db, "users", currentUser.uid), { following }, { merge: true })
      .catch(err => console.warn("Erreur sync abonnements Firestore:", err));
  }

  // Mettre à jour le compteur d'abonnés du créateur (Firestore + cache local + UI instantanée)
  const delta = isNowFollowing ? 1 : -1;
  const subsMap = JSON.parse(localStorage.getItem('fxlab_creator_subs')) || {};
  const subCountEl = document.getElementById('userSubCount');
  const urlParams = new URLSearchParams(window.location.hash.split('?')[1] || window.location.search);
  const viewingUid = urlParams.get('uid') || (currentUser ? currentUser.uid : null);

  let baseCount = subsMap[targetUid] ?? 0;
  if (subCountEl && viewingUid === targetUid) {
    const domVal = parseInt(subCountEl.textContent, 10);
    if (!Number.isNaN(domVal)) baseCount = domVal;
  }
  const newCount = Math.max(0, baseCount + delta);
  subsMap[targetUid] = newCount;
  localStorage.setItem('fxlab_creator_subs', JSON.stringify(subsMap));

  if (subCountEl && viewingUid === targetUid) {
    subCountEl.textContent = newCount;
  }

  // Mettre à jour le texte d'abonnés sur les cartes de packs visibles
  document.querySelectorAll(`.pack-creator-row[data-author-id="${targetUid}"] .pack-sub-label`).forEach(el => {
    el.textContent = `${newCount} abonné${newCount > 1 ? 's' : ''}`;
  });

  if (db && targetUid) {
    setDoc(doc(db, "users", targetUid), {
      subscribersCount: increment(delta)
    }, { merge: true }).catch(err => console.warn("Erreur MAJ abonnés Firestore:", err));
  }

  if (btn) {
    btn.textContent = isNowFollowing ? 'Abonné ✓' : '+ S\'abonner';
    btn.classList.toggle('btn-primary', !isNowFollowing);
    btn.classList.toggle('btn', isNowFollowing);
  }

  if (window.showToast) {
    window.showToast(isNowFollowing ? `Vous suivez maintenant ${targetName}` : `Désabonné de ${targetName}`);
  }

  if (window.renderSubscriptionsPage) {
    window.renderSubscriptionsPage();
  }
}
window.toggleFollowUser = toggleFollowUser;
window.getFollowedUsers = getFollowedUsers;

// Système de secours local (LocalStorage) si Firebase n'est pas configuré
class LocalAuthService {
  constructor() {
    this.currentUser = JSON.parse(localStorage.getItem('fxlab_current_user')) || null;
    this.listeners = [];
  }

  onAuthStateChanged(cb) {
    this.listeners.push(cb);
    cb(this.currentUser);
  }

  notify() {
    this.listeners.forEach(cb => cb(this.currentUser));
  }

  async register(email, password, pseudo, bio) {
    const users = JSON.parse(localStorage.getItem('fxlab_users')) || [];
    if (users.find(u => u.email === email)) {
      throw new Error("Cet email est déjà utilisé.");
    }
    const user = {
      uid: 'user_' + Date.now(),
      email,
      displayName: pseudo || email.split('@')[0],
      bio: bio || "Créateur de contenu sur FXLab",
      createdAt: new Date().toISOString()
    };
    users.push({ ...user, password });
    localStorage.setItem('fxlab_users', JSON.stringify(users));
    this.currentUser = user;
    localStorage.setItem('fxlab_current_user', JSON.stringify(user));
    this.notify();
    return user;
  }

  async login(email, password) {
    const users = JSON.parse(localStorage.getItem('fxlab_users')) || [];
    const user = users.find(u => u.email === email && u.password === password);
    if (!user) {
      throw new Error("Email ou mot de passe incorrect.");
    }
    const safeUser = { uid: user.uid, email: user.email, displayName: user.displayName, bio: user.bio, photoURL: user.photoURL };
    this.currentUser = safeUser;
    localStorage.setItem('fxlab_current_user', JSON.stringify(safeUser));
    this.notify();
    return safeUser;
  }

  async googleLogin() {
    const user = {
      uid: 'user_google_' + Date.now(),
      email: "roman.ferriere4@gmail.com",
      displayName: "romanf888",
      bio: "Créateur authentifié",
      createdAt: new Date().toISOString()
    };
    this.currentUser = user;
    localStorage.setItem('fxlab_current_user', JSON.stringify(user));
    this.notify();
    return user;
  }

  async logout() {
    this.currentUser = null;
    localStorage.removeItem('fxlab_current_user');
    this.notify();
  }

  async getUser(uid) {
    if (this.currentUser && this.currentUser.uid === uid) return this.currentUser;
    const users = JSON.parse(localStorage.getItem('fxlab_users')) || [];
    return users.find(u => u.uid === uid) || null;
  }

  async addPack(pack) {
    const userPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
    const newPack = {
      ...pack,
      id: 'pack_' + Date.now(),
      createdAt: new Date().toISOString()
    };
    userPacks.unshift(newPack);
    localStorage.setItem('fxlab_community_packs', JSON.stringify(userPacks));
    return newPack;
  }

  async getUserPacks(userId) {
    const userPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
    return userPacks.filter(p => p.authorId === userId);
  }
}

const localService = new LocalAuthService();

// Mise à jour de la barre de navigation
function updateNavUI(user) {
  const slot = document.getElementById('navAuthSlot');
  const mobSlot = document.getElementById('mobileAuthSlot');

  if (user) {
    const avatarHtml = user.photoURL 
      ? `<img src="${user.photoURL}" alt="${user.displayName || 'Profil'}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:2px solid var(--accent);display:block;box-shadow:0 0 10px rgba(0,255,255,0.3);transition:transform 0.2s ease;">`
      : `<span style="width:36px;height:36px;border-radius:50%;background:rgba(0,255,255,0.15);color:var(--accent);display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:0.95rem;border:2px solid var(--accent);box-shadow:0 0 10px rgba(0,255,255,0.2);">${(user.displayName || 'U').charAt(0).toUpperCase()}</span>`;

    const isAdmin = isAdminUser(user);

    const html = `
      <div style="display:inline-flex; align-items:center; gap:14px; margin-left:4px;">
        <div class="create-dropdown" id="createDropdownWrapper">
          <button class="btn-create-plus" onclick="toggleCreateMenu(event)" title="Créer / Publier" aria-label="Créer">
            +
          </button>
          <div class="create-menu" id="createMenu">
            <button class="create-menu-item" onclick="quickPublishPack()">
              <span>📦</span> Publier un preset
            </button>
            <button class="create-menu-item" onclick="quickCreateDiscussion()">
              <span>💬</span> Ouvrir un sujet Wiki
            </button>
            ${isAdmin ? `
              <button class="create-menu-item admin-only" onclick="quickPublishArticle()" style="color:#fbbf24; border-top:1px solid rgba(255,255,255,0.06); margin-top:2px; padding-top:10px;">
                <span>👑</span> Publier un article
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Menu Profil YouTube-like -->
        <div class="profile-dropdown" id="profileDropdownWrapper">
          <button onclick="toggleProfileMenu(event)" style="background:none;border:none;padding:0;cursor:pointer;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;transition:transform 0.2s ease;">
            ${avatarHtml}
          </button>
          <div class="profile-menu" id="profileMenu">
            <div class="profile-menu-header">
              ${user.photoURL 
                ? `<img src="${user.photoURL}" alt="${user.displayName || 'Profil'}">` 
                : `<div class="avatar-fallback">${(user.displayName || 'U').charAt(0).toUpperCase()}</div>`}
              <div class="profile-menu-info">
                <h4>${user.displayName || 'Créateur'}</h4>
                <span>${user.email || ''}</span>
              </div>
            </div>
            <div class="profile-menu-list">
              <button class="profile-menu-btn" onclick="openProfileFromMenu()">
                <span class="icon">👤</span> ${window.t ? window.t('menu_profile') : 'Accéder au profil'}
              </button>
              <button class="profile-menu-btn" onclick="openStudioFromMenu()">
                <span class="icon">📊</span> ${window.t ? window.t('menu_studio') : 'FXLab Studio'}
              </button>
              <button class="profile-menu-btn" onclick="openSettingsFromMenu()">
                <span class="icon">⚙️</span> ${window.t ? window.t('menu_settings') : 'Paramètres du compte'}
              </button>
              <div class="profile-menu-divider"></div>
              <button class="profile-menu-btn logout" onclick="handleLogout()">
                <span class="icon">🚪</span> ${window.t ? window.t('menu_logout') : 'Se déconnecter'}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
    if (slot) slot.innerHTML = html;
    if (mobSlot) mobSlot.innerHTML = html;
  } else {
    const html = `
      <a href="#auth" onclick="navigateTo('auth')" class="btn" style="padding:6px 14px;font-size:0.85rem;cursor:pointer;">
        Connexion
      </a>
    `;
    if (slot) slot.innerHTML = html;
    if (mobSlot) mobSlot.innerHTML = html;
  }

  // Activer/Désactiver l'accès admin pour les articles
  const adminPostBox = document.getElementById('adminPostArticleBox');
  if (adminPostBox) {
    adminPostBox.style.display = isAdminUser(user) ? 'block' : 'none';
  }

  // Si on est sur la page profil, forcer la mise à jour du rôle
  const roleBadge = document.getElementById('userRoleBadge');
  if (roleBadge && user) {
    const isAdmin = isAdminUser(user);
    if (isAdmin) {
      roleBadge.innerHTML = '👑 Administrateur';
      roleBadge.style.borderColor = '#fbbf24';
      roleBadge.style.color = '#fbbf24';
    }
  }
}

// Générer le HTML du bandeau créateur (logo + pseudo + bouton s'abonner) sur les cartes de packs
function renderCreatorRowHtml(p) {
  const authorName = p.author || 'Créateur';
  const safeName = authorName.replace(/'/g, "\\'");
  const safePhoto = (p.authorPhoto || '').replace(/'/g, "\\'");
  const initial = authorName.charAt(0).toUpperCase();
  const avatarHtml = p.authorPhoto
    ? `<img src="${p.authorPhoto}" alt="${authorName}" onerror="this.outerHTML='<span style=\\'width:24px;height:24px;border-radius:50%;background:rgba(0,255,255,0.15);color:var(--accent);display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:0.72rem;border:1px solid var(--accent);flex-shrink:0;\\'>${initial}</span>'" style="width:24px;height:24px;border-radius:50%;object-fit:cover;border:1px solid var(--accent);flex-shrink:0;">`
    : `<span style="width:24px;height:24px;border-radius:50%;background:rgba(0,255,255,0.15);color:var(--accent);display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:0.72rem;border:1px solid var(--accent);flex-shrink:0;">${initial}</span>`;

  const currentUser = auth ? auth.currentUser : localService.currentUser;
  const isOwnPack = currentUser && p.authorId === currentUser.uid;
  const following = getFollowedUsers();
  const isFollowed = p.authorId && following.some(f => f.uid === p.authorId);
  const subsMap = JSON.parse(localStorage.getItem('fxlab_creator_subs')) || {};
  const subCount = Math.max(0, p.authorSubs ?? subsMap[p.authorId] ?? 0);
  const subLabel = `${subCount} abonné${subCount > 1 ? 's' : ''}`;
  const followBtnHtml = (p.authorId && !isOwnPack) ? `
    <button type="button" class="${isFollowed ? 'btn' : 'btn-primary'}" onclick="event.stopPropagation(); toggleFollowUser('${p.authorId}', '${safeName}', this, '${safePhoto}')" style="padding:3px 10px; font-size:0.75rem; border-radius:999px; margin-left:auto; flex-shrink:0;">
      ${isFollowed ? 'Abonné ✓' : '+ S\'abonner'}
    </button>
  ` : '';

  const profileLinkAttr = p.authorId
    ? `href="#profile?uid=${p.authorId}" onclick="navigateTo('profile','','${p.authorId}')"`
    : `href="javascript:void(0)"`;

  return `
    <div class="pack-creator-row" data-author-id="${p.authorId || ''}" style="display:flex; align-items:center; gap:8px; margin:6px 0 10px; padding:6px 8px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); border-radius:10px;">
      <a ${profileLinkAttr} style="display:inline-flex; align-items:center; gap:8px; color:#fff; font-weight:600; font-size:0.85rem; text-decoration:none; min-width:0; overflow:hidden;" title="Voir le profil de ${authorName}">
        ${avatarHtml}
        <span style="display:flex; flex-direction:column; min-width:0; line-height:1.2;">
          <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${authorName}</span>
          <span class="pack-sub-label" style="font-size:0.7rem; color:var(--muted); font-weight:500;">${subLabel}</span>
        </span>
      </a>
      ${followBtnHtml}
    </div>
  `;
}
window.renderCreatorRowHtml = renderCreatorRowHtml;

// Incrémenter le compteur de téléchargement réel d'un pack (total + par jour)
async function trackPackDownload(packId) {
  const todayKey = new Date().toISOString().slice(0, 10);
  try {
    const localPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
    const pack = localPacks.find(p => p.id === packId);
    if (pack) {
      pack.downloads = (pack.downloads || 0) + 1;
      if (!pack.downloadsByDay) pack.downloadsByDay = {};
      pack.downloadsByDay[todayKey] = (pack.downloadsByDay[todayKey] || 0) + 1;
      localStorage.setItem('fxlab_community_packs', JSON.stringify(localPacks));
    }

    if (db) {
      const packRef = doc(db, "packs", packId);
      await setDoc(packRef, {
        downloads: increment(1),
        downloadsByDay: { [todayKey]: increment(1) }
      }, { merge: true });
    }
  } catch (err) {
    console.warn("Erreur suivi téléchargement :", err);
  }
}
window.trackPackDownload = trackPackDownload;

// Incrémenter le compteur de vues réelles d'un pack (total + par jour)
async function trackPackView(packId) {
  const todayKey = new Date().toISOString().slice(0, 10);
  try {
    const localPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
    const pack = localPacks.find(p => p.id === packId);
    if (pack) {
      pack.views = (pack.views || 0) + 1;
      if (!pack.viewsByDay) pack.viewsByDay = {};
      pack.viewsByDay[todayKey] = (pack.viewsByDay[todayKey] || 0) + 1;
      localStorage.setItem('fxlab_community_packs', JSON.stringify(localPacks));
    }

    if (db) {
      const packRef = doc(db, "packs", packId);
      await setDoc(packRef, {
        views: increment(1),
        viewsByDay: { [todayKey]: increment(1) }
      }, { merge: true });
    }
  } catch (err) {
    console.warn("Erreur suivi vue :", err);
  }
}
window.trackPackView = trackPackView;

// Synchroniser les favoris utilisateur vers Firestore
window.syncUserLikeToFirestore = async function (presetId, isLiked) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!db || !currentUser) return;
  try {
    const likesObj = JSON.parse(localStorage.getItem('fxlab_likes')) || {};
    await setDoc(doc(db, "users", currentUser.uid), { likes: likesObj }, { merge: true });
  } catch (err) {
    console.warn("Erreur sync favoris Firestore:", err);
  }
};

window.refreshNavUI = function () {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  updateNavUI(currentUser);
};

// Charger tous les packs communautaires Firestore/Local pour le catalogue global et l'accueil
async function loadAllCommunityPacks() {
  let allPacks = [];

  if (db) {
    try {
      const q = query(collection(db, "packs"));
      const querySnapshot = await getDocs(q);
      querySnapshot.forEach((doc) => {
        allPacks.push({ id: doc.id, ...doc.data() });
      });
    } catch (e) {
      console.warn("Erreur lecture packs communautaires Firestore :", e);
    }
  }

  // Fusionner avec le stockage local
  const localPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
  localPacks.forEach(lp => {
    if (!allPacks.find(p => p.id === lp.id)) {
      allPacks.push(lp);
    }
  });

  // Enrichir les packs avec la photo et le nombre d'abonnés du créateur depuis Firestore
  if (db && allPacks.length > 0) {
    const authorCache = {};
    const uniqueAuthorIds = [...new Set(allPacks.map(p => p.authorId).filter(Boolean))];
    await Promise.all(uniqueAuthorIds.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, "users", uid));
        if (snap.exists()) {
          authorCache[uid] = snap.data();
        }
      } catch (e) {
        console.warn("Erreur lecture infos créateur:", e);
      }
    }));
    allPacks.forEach(p => {
      const info = authorCache[p.authorId];
      if (info) {
        if (!p.authorPhoto && info.photoURL) p.authorPhoto = info.photoURL;
        p.authorSubs = Math.max(0, info.subscribersCount || 0);
      }
    });
  }

  // Injecter dans la liste des presets globaux
  if (window.setCommunityPresets) {
    window.setCommunityPresets(allPacks);
  }

  // Notifications créateurs suivis (nouveau pack publié depuis la dernière visite)
  const following = getFollowedUsers();
  const lastSeenTs = localStorage.getItem('fxlab_last_seen_pack_ts');
  if (following.length > 0 && allPacks.length > 0) {
    const followedUids = new Set(following.map(f => f.uid));
    const latestFromFollowed = allPacks
      .filter(p => p.authorId && followedUids.has(p.authorId) && p.createdAt)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];

    if (latestFromFollowed) {
      if (lastSeenTs && new Date(latestFromFollowed.createdAt) > new Date(lastSeenTs)) {
        if (window.showToast) {
          window.showToast(`🔔 Nouveau pack de ${latestFromFollowed.author || 'Créateur'} : ${latestFromFollowed.title}`);
        }
      }
      localStorage.setItem('fxlab_last_seen_pack_ts', latestFromFollowed.createdAt);
    }
  }

  // Rendu des packs à la une sur l'accueil
  const homeGrid = document.getElementById('homeFeaturedGrid');
  if (homeGrid) {
    if (allPacks.length === 0) {
      homeGrid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 40px; background: #0c0e12; border-radius: 16px; border: 1px dashed var(--card-border);">
          <p style="font-size: 1.1rem; color: #fff; margin-bottom: 6px;">Aucun pack publié pour le moment</p>
          <p style="color: var(--muted); margin: 0 0 16px;">Soyez le premier créateur à partager une ressource avec la communauté !</p>
          <button class="btn-primary" onclick="navigateTo('profile')" style="display:inline-flex;width:auto;">Publier un pack 🚀</button>
        </div>
      `;
    } else {
      homeGrid.innerHTML = allPacks.slice(0, 3).map(p => {
        const badgesHtml = (p.compatibility || []).map(c => `<span class="badge-tag">${c}</span>`).join('');
        const loc = window.getLocalizedPackText ? window.getLocalizedPackText(p) : { title: p.title, desc: p.desc };
        const dlLabel = window.t ? window.t('btn_download') : 'Télécharger';
        return `
          <article class="card ${p.category}">
            <div class="thumb">
              <img src="${p.thumbnail}" alt="${loc.title}" loading="lazy">
              <span class="label">Communauté</span>
            </div>
            <div class="content">
              <h4 class="title" data-pack-title="${p.id}">${loc.title}</h4>
              ${renderCreatorRowHtml(p)}
              <p class="desc" data-pack-desc="${p.id}">${loc.desc}</p>
              <div class="compat-badges">${badgesHtml}</div>
              <div class="actions">
                <button type="button" class="btn-primary" onclick="if(window.requestPackDownload) requestPackDownload('${p.id}', '${(p.downloadUrl || '').replace(/'/g, "\\'")}')">${dlLabel}</button>
              </div>
            </div>
          </article>
        `;
      }).join('');
    }
  }
}
window.loadAllCommunityPacks = loadAllCommunityPacks;

// Initialisation globale de l'écouteur d'état
if (auth) {
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      try {
        const docSnap = await getDoc(doc(db, "users", user.uid));
        if (docSnap.exists()) {
          const data = docSnap.data();
          user.bio = data.bio;
          if (data.photoURL) user.photoURL = data.photoURL;
          if (data.displayName) user.displayName = data.displayName;
          if (Array.isArray(data.following)) {
            localStorage.setItem('fxlab_following', JSON.stringify(data.following));
          }
          if (data.likes && typeof data.likes === 'object') {
            localStorage.setItem('fxlab_likes', JSON.stringify(data.likes));
          }
          // Synchroniser la photoURL Google vers Firestore si absente
          if (!data.photoURL && user.photoURL) {
            await setDoc(doc(db, "users", user.uid), { photoURL: user.photoURL }, { merge: true });
          }
        } else if (user.photoURL || user.displayName) {
          await setDoc(doc(db, "users", user.uid), {
            displayName: user.displayName || '',
            photoURL: user.photoURL || '',
            email: user.email || ''
          }, { merge: true });
        }
      } catch (e) {
        console.warn("Firestore user read warning :", e);
      }
    }
    updateNavUI(user);
    handlePageAuth(user);
    loadAllCommunityPacks();
    loadArticles();
    loadWikiDiscussions();
    if (window.renderStudioDashboard) window.renderStudioDashboard();
  });
} else {
  localService.onAuthStateChanged((user) => {
    updateNavUI(user);
    handlePageAuth(user);
    loadAllCommunityPacks();
    loadArticles();
    loadWikiDiscussions();
    if (window.renderStudioDashboard) window.renderStudioDashboard();
  });
}

// Actions Auth globales
window.handleLogin = async function (e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;
  const errBox = document.getElementById('authError');
  errBox.style.display = 'none';

  try {
    if (auth) {
      await signInWithEmailAndPassword(auth, email, password);
    } else {
      await localService.login(email, password);
    }
    if (window.navigateTo) window.navigateTo('profile');
  } catch (err) {
    errBox.textContent = err.message || "Erreur de connexion";
    errBox.style.display = 'block';
  }
};

window.handleRegister = async function (e) {
  e.preventDefault();
  const pseudo = document.getElementById('regPseudo').value;
  const email = document.getElementById('regEmail').value;
  const password = document.getElementById('regPassword').value;
  const bio = document.getElementById('regBio').value;
  const errBox = document.getElementById('authError');
  errBox.style.display = 'none';

  try {
    if (auth) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: pseudo });
      await setDoc(doc(db, "users", cred.user.uid), {
        displayName: pseudo,
        email: email,
        bio: bio,
        createdAt: serverTimestamp()
      });
    } else {
      await localService.register(email, password, pseudo, bio);
    }
    if (window.navigateTo) window.navigateTo('profile');
  } catch (err) {
    errBox.textContent = err.message || "Erreur d'inscription";
    errBox.style.display = 'block';
  }
};

window.handleGoogleAuth = async function () {
  const errBox = document.getElementById('authError');
  if (errBox) errBox.style.display = 'none';

  try {
    if (auth) {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      await setDoc(doc(db, "users", result.user.uid), {
        displayName: result.user.displayName,
        email: result.user.email,
        createdAt: serverTimestamp()
      }, { merge: true });
    } else {
      await localService.googleLogin();
    }
    if (window.navigateTo) window.navigateTo('profile');
  } catch (err) {
    if (errBox) {
      errBox.textContent = err.message || "Erreur avec Google";
      errBox.style.display = 'block';
    }
  }
};

window.handleLogout = async function () {
  if (auth) {
    await signOut(auth);
  } else {
    await localService.logout();
  }
  if (window.navigateTo) window.navigateTo('home');
};

// Logique spécifique à la vue profil (SPA)
async function handlePageAuth(currentUser) {
  const urlParams = new URLSearchParams(window.location.hash.split('?')[1] || window.location.search);
  const targetUid = urlParams.get('uid') || (currentUser ? currentUser.uid : null);

  const isOwner = currentUser && (currentUser.uid === targetUid);
  const ownerActions = document.getElementById('ownerActions');
  if (ownerActions) {
    ownerActions.style.display = isOwner ? 'flex' : 'none';
  }

  const followBtn = document.getElementById('profileFollowBtn');
  if (followBtn) {
    if (currentUser && !isOwner && targetUid) {
      const following = getFollowedUsers();
      const isFollowed = following.some(f => f.uid === targetUid);
      followBtn.style.display = 'inline-flex';
      followBtn.textContent = isFollowed ? 'Abonné ✓' : '+ S\'abonner';
      followBtn.classList.toggle('btn-primary', !isFollowed);
      followBtn.classList.toggle('btn', isFollowed);
    } else {
      followBtn.style.display = 'none';
    }
  }

  if (!targetUid) {
    const nameEl = document.getElementById('userName');
    if (nameEl) nameEl.textContent = "Connectez-vous pour voir votre profil";
    return;
  }

  // Charger les données du créateur
  let targetUser = (isOwner && currentUser) ? {
    displayName: currentUser.displayName,
    photoURL: currentUser.photoURL,
    email: currentUser.email,
    bio: currentUser.bio
  } : null;

  if (db && targetUid) {
    try {
      const snap = await getDoc(doc(db, "users", targetUid));
      if (snap.exists()) {
        const firestoreData = snap.data();
        targetUser = { ...targetUser, ...firestoreData };
        if (isOwner && currentUser) {
          if (firestoreData.photoURL) currentUser.photoURL = firestoreData.photoURL;
          if (firestoreData.displayName) currentUser.displayName = firestoreData.displayName;
          if (firestoreData.bio) currentUser.bio = firestoreData.bio;
        }
      }
    } catch (e) {
      console.warn("Erreur lecture utilisateur:", e);
    }
  } else if (targetUid) {
    const localData = await localService.getUser(targetUid);
    if (localData) targetUser = { ...targetUser, ...localData };
  }

  const nameEl = document.getElementById('userName');
  const bioEl = document.getElementById('userBio');
  const avatarEl = document.getElementById('userAvatar');
  const socialsEl = document.getElementById('userSocials');
  const roleBadge = document.getElementById('userRoleBadge');

  if (targetUser) {
    const displayName = targetUser.displayName || targetUser.email || "Créateur";
    if (nameEl) nameEl.textContent = displayName;
    if (bioEl) bioEl.textContent = targetUser.bio || (window.t ? window.t('profile_no_bio') : "Ce créateur n'a pas encore ajouté de bio.");
    const subCountEl = document.getElementById('userSubCount');
    if (subCountEl) {
      const subsMap = JSON.parse(localStorage.getItem('fxlab_creator_subs')) || {};
      const subCount = Math.max(0, targetUser.subscribersCount ?? subsMap[targetUid] ?? 0);
      subCountEl.textContent = subCount;
    }
    
    if (roleBadge) {
      const isAdmin = isAdminUser(targetUser);
      roleBadge.innerHTML = isAdmin
        ? (window.t ? window.t('profile_admin') : '👑 Administrateur')
        : (window.t ? window.t('profile_member') : 'Membre créateur');
      roleBadge.style.borderColor = isAdmin ? '#fbbf24' : 'rgba(255,255,255,0.1)';
      roleBadge.style.color = isAdmin ? '#fbbf24' : 'inherit';
    }

    if (avatarEl) {
      const pUrl = targetUser.photoURL || (isOwner && currentUser ? currentUser.photoURL : null);
      const initial = displayName.charAt(0).toUpperCase();
      if (pUrl) {
        avatarEl.innerHTML = `<img src="${pUrl}" alt="${displayName}" onerror="this.outerHTML='<span>${initial}</span>'">`;
      } else {
        avatarEl.innerHTML = initial;
      }
    }

    if (socialsEl) {
      let socialsHtml = '';
      if (targetUser.youtube) {
        socialsHtml += `<a href="${targetUser.youtube}" target="_blank" rel="noopener" class="social-tag">▶ YouTube</a>`;
      }
      if (targetUser.discord) {
        socialsHtml += `<span class="social-tag">💬 ${targetUser.discord}</span>`;
      }
      socialsEl.innerHTML = socialsHtml;
    }

    if (isOwner) {
      const editPseudo = document.getElementById('editPseudo');
      const editAvatar = document.getElementById('editAvatar');
      const editBio = document.getElementById('editBio');
      const editYoutube = document.getElementById('editYoutube');
      const editDiscord = document.getElementById('editDiscord');

      if (editPseudo) editPseudo.value = targetUser.displayName || '';
      if (editAvatar) editAvatar.value = targetUser.photoURL || '';
      if (editBio) editBio.value = targetUser.bio || '';
      if (editYoutube) editYoutube.value = targetUser.youtube || '';
      if (editDiscord) editDiscord.value = targetUser.discord || '';
    }
  } else if (nameEl) {
    nameEl.textContent = "Créateur inconnu";
  }

  loadCreatorPacks(targetUid);
}

// Mise à jour du profil utilisateur
window.handleUpdateProfile = async function (e) {
  e.preventDefault();
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!currentUser) return;

  const pseudo = document.getElementById('editPseudo').value.trim();
  const avatarUrl = document.getElementById('editAvatar').value.trim();
  const bio = document.getElementById('editBio').value.trim();
  const youtube = document.getElementById('editYoutube').value.trim();
  const discord = document.getElementById('editDiscord').value.trim();

  const updateData = {
    displayName: pseudo || currentUser.displayName,
    photoURL: avatarUrl || null,
    bio: bio,
    youtube: youtube || null,
    discord: discord || null
  };

  try {
    if (auth && auth.currentUser) {
      await updateProfile(auth.currentUser, {
        displayName: updateData.displayName,
        photoURL: updateData.photoURL
      });
      await setDoc(doc(db, "users", auth.currentUser.uid), updateData, { merge: true });
    } else {
      const updatedUser = { ...currentUser, ...updateData };
      localStorage.setItem('fxlab_current_user', JSON.stringify(updatedUser));
      localService.currentUser = updatedUser;
    }

    if (window.showToast) window.showToast("Profil mis à jour avec succès ! ✨");
    document.getElementById('editProfileBox').style.display = 'none';
    
    if (auth && auth.currentUser) {
      auth.currentUser.photoURL = updateData.photoURL;
      auth.currentUser.displayName = updateData.displayName;
    }

    updateNavUI(auth ? auth.currentUser : localService.currentUser);
    handlePageAuth(auth ? auth.currentUser : localService.currentUser);
  } catch (err) {
    alert("Erreur lors de la mise à jour du profil : " + err.message);
  }
};

async function loadCreatorPacks(userId) {
  const grid = document.getElementById('userPacksGrid');
  const countEl = document.getElementById('userPackCount');
  if (!grid) return;

  let packs = [];

  if (db) {
    try {
      const q = query(collection(db, "packs"), where("authorId", "==", userId));
      const querySnapshot = await getDocs(q);
      querySnapshot.forEach((doc) => {
        packs.push({ id: doc.id, ...doc.data() });
      });
    } catch (e) {
      console.warn("Erreur Firestore packs:", e);
    }
  }

  if (packs.length === 0) {
    packs = await localService.getUserPacks(userId);
  }

  window._creatorPacksCache = packs;
  if (countEl) countEl.textContent = packs.length;

  if (packs.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 40px; background: #0c0e12; border-radius: 16px; border: 1px dashed var(--card-border);">
        <p style="font-size: 1.1rem; color: #fff; margin-bottom: 6px;">Aucun pack publié pour le moment</p>
        <p style="color: var(--muted); margin: 0;">Ce créateur n'a pas encore partagé de ressources publiquement.</p>
      </div>
    `;
    return;
  }

  const currentUser = auth ? auth.currentUser : localService.currentUser;
  const canManage = currentUser && (currentUser.uid === userId || isAdminUser(currentUser));

  grid.innerHTML = packs.map(p => {
    const badgesHtml = (p.compatibility || []).map(c => `<span class="badge-tag">${c}</span>`).join('');
    const loc = window.getLocalizedPackText ? window.getLocalizedPackText(p) : { title: p.title, desc: p.desc };
    const dlLabel = window.t ? window.t('btn_download') : 'Télécharger';
    const editLabel = window.t ? window.t('btn_edit') : '✏️ Modifier';
    const delLabel = window.t ? window.t('btn_delete') : '🗑️ Supprimer';
    const manageHtml = canManage ? `
      <button type="button" class="btn" onclick="openEditPack('${p.id}')" style="padding:8px 12px; font-size:0.85rem;">${editLabel}</button>
      <button type="button" class="btn" onclick="handleDeletePack('${p.id}')" style="padding:8px 12px; font-size:0.85rem; color:#ef4444; border-color:rgba(239,68,68,0.3);">${delLabel}</button>
    ` : '';
    return `
      <article class="card ${p.category}">
        <div class="thumb">
          <img src="${p.thumbnail}" alt="${loc.title}" loading="lazy">
          <span class="label">Créateur</span>
        </div>
        <div class="content">
          <h4 class="title" data-pack-title="${p.id}">${loc.title}</h4>
          <p class="desc" data-pack-desc="${p.id}">${loc.desc}</p>
          <div class="compat-badges">${badgesHtml}</div>
          <div class="actions" style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-primary" onclick="if(window.requestPackDownload) requestPackDownload('${p.id}', '${(p.downloadUrl || '').replace(/'/g, "\\'")}')">${dlLabel}</button>
            ${manageHtml}
          </div>
        </div>
      </article>
    `;
  }).join('');
}

// Ouvrir le formulaire pré-rempli pour modifier un pack
window.openEditPack = function (packId) {
  const pack = (window._creatorPacksCache || []).find(p => p.id === packId);
  if (!pack) return;

  window._editingPackId = packId;
  document.getElementById('packTitle').value = pack.title || '';
  document.getElementById('packCategory').value = pack.category || 'transitions';
  document.getElementById('packThumb').value = pack.thumbnail || '';
  document.getElementById('packUrl').value = pack.downloadUrl || '';
  document.getElementById('packCompat').value = (pack.compatibility || []).join(', ');
  document.getElementById('packDesc').value = pack.desc || '';

  const box = document.getElementById('publishBox');
  if (box) {
    const heading = box.querySelector('h3');
    const submitBtn = box.querySelector('button[type="submit"]');
    if (heading) heading.textContent = 'Modifier le pack';
    if (submitBtn) submitBtn.textContent = 'Enregistrer les modifications 💾';
    box.style.display = 'block';
    box.scrollIntoView({ behavior: 'smooth' });
  }
};

const DISBOX_WEBHOOK_URL = "https://discord.com/api/webhooks/1411319591732252793/G9e4hluz96waM-VpLNIWByjJ5cWLf66vT_zmPPM7lKnDZQnbVHbV-t9DcYfT0SKYptqr";

function extractDisboxMessageIds(pack) {
  if (!pack) return [];
  if (Array.isArray(pack.disboxMessageIds) && pack.disboxMessageIds.length > 0) {
    return pack.disboxMessageIds;
  }
  const url = pack.downloadUrl || '';
  try {
    const u = new URL(url, window.location.origin);
    const dl = u.searchParams.get('dl');
    if (dl) return dl.split(',').filter(Boolean);
  } catch {}
  const msgMap = JSON.parse(localStorage.getItem('fxlab_disbox_msg_map')) || {};
  if (Array.isArray(msgMap[url])) return msgMap[url];
  return [];
}

// Supprimer un pack publié (Firestore + localStorage + Discord Disbox)
window.handleDeletePack = async function (packId) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!currentUser) {
    alert("Vous devez être connecté pour supprimer un pack.");
    return;
  }
  if (!confirm("Voulez-vous vraiment supprimer ce pack (et son fichier hébergé sur Discord) ? Cette action est irréversible.")) {
    return;
  }

  try {
    // Récupérer les IDs des messages Discord associés avant suppression
    let targetPack = (window._creatorPacksCache || []).find(p => p.id === packId)
      || (window._studioMyPacks || []).find(p => p.id === packId);

    if (!targetPack && db) {
      const snap = await getDoc(doc(db, "packs", packId));
      if (snap.exists()) targetPack = { id: snap.id, ...snap.data() };
    }

    const msgIds = extractDisboxMessageIds(targetPack);
    if (msgIds.length > 0) {
      await Promise.all(msgIds.map(id =>
        fetch(`${DISBOX_WEBHOOK_URL}/messages/${id}`, { method: "DELETE" })
          .catch(err => console.warn("Erreur suppression Discord:", err))
      ));
    }

    if (db) {
      await deleteDoc(doc(db, "packs", packId));
    }
    const localPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
    const filtered = localPacks.filter(p => p.id !== packId);
    localStorage.setItem('fxlab_community_packs', JSON.stringify(filtered));

    if (window.showToast) window.showToast("Pack supprimé de FXLab et de Discord !");
    loadCreatorPacks(currentUser.uid);
    loadAllCommunityPacks();
    if (window.renderStudioDashboard) window.renderStudioDashboard();
  } catch (err) {
    alert("Erreur lors de la suppression : " + err.message);
  }
};

// Publier ou modifier un pack
window.handleCreatePack = async function (e) {
  e.preventDefault();
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!currentUser) {
    alert("Vous devez être connecté pour publier.");
    return;
  }

  const title = document.getElementById('packTitle').value;
  const category = document.getElementById('packCategory').value;
  const thumb = document.getElementById('packThumb').value;
  const url = document.getElementById('packUrl').value.trim();
  const compatRaw = document.getElementById('packCompat').value;
  const desc = document.getElementById('packDesc').value;

  const isDisboxUrl = url.includes('disbox') || url.includes('cdn.discordapp.com') || url.includes('media.discordapp.net') || url.includes('?dl=');
  if (!isDisboxUrl) {
    alert("Seuls les liens hébergés via Disbox 2.0 sont autorisés. Cliquez sur « Importer mon fichier sur Disbox 2.0 ».");
    return;
  }

  const disboxIds = window._pendingDisboxMsgIds || extractDisboxMessageIds({ downloadUrl: url });
  window._pendingDisboxMsgIds = null;

  const compat = compatRaw ? compatRaw.split(',').map(s => s.trim()) : ['Tous logiciels'];

  try {
    if (window._editingPackId) {
      const packId = window._editingPackId;
      const updatedFields = {
        title,
        category,
        thumbnail: thumb,
        downloadUrl: url,
        compatibility: compat,
        desc,
        updatedAt: new Date().toISOString()
      };
      if (window._pendingPackTranslations) {
        updatedFields.translations = window._pendingPackTranslations;
        window._pendingPackTranslations = null;
      }

      if (db) {
        await updateDoc(doc(db, "packs", packId), updatedFields);
      }
      const localPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
      const idx = localPacks.findIndex(p => p.id === packId);
      if (idx !== -1) {
        localPacks[idx] = { ...localPacks[idx], ...updatedFields };
        localStorage.setItem('fxlab_community_packs', JSON.stringify(localPacks));
      }

      window._editingPackId = null;
      if (window.showToast) window.showToast("Pack modifié avec succès !");
    } else {
      const packData = {
        title,
        category,
        thumbnail: thumb,
        downloadUrl: url,
        compatibility: compat,
        desc,
        downloads: 0,
        authorId: currentUser.uid,
        author: currentUser.displayName || "Créateur FXLab",
        authorPhoto: currentUser.photoURL || "",
        disboxMessageIds: disboxIds,
        translations: window._pendingPackTranslations || null,
        createdAt: new Date().toISOString()
      };
      window._pendingPackTranslations = null;

      if (db) {
        await addDoc(collection(db, "packs"), packData);
      } else {
        await localService.addPack(packData);
      }
      if (window.showToast) window.showToast("Pack publié avec succès !");
    }

    document.getElementById('createPackForm').reset();
    const box = document.getElementById('publishBox');
    if (box) {
      const heading = box.querySelector('h3');
      const submitBtn = box.querySelector('button[type="submit"]');
      if (heading) heading.textContent = 'Publier un nouveau pack de ressources';
      if (submitBtn) submitBtn.textContent = 'Mettre en ligne mon pack 🚀';
      box.style.display = 'none';
    }
    loadCreatorPacks(currentUser.uid);
    loadAllCommunityPacks();
    if (window.renderStudioDashboard) window.renderStudioDashboard();
  } catch (err) {
    alert("Erreur lors de l'enregistrement : " + err.message);
  }
};

// ==================== GESTION DES ARTICLES (ADMIN UNIQUEMENT) ====================
async function loadArticles() {
  const newsGrid = document.getElementById('newsGrid');
  const homeGrid = document.getElementById('homeArticlesGrid');
  let articles = [];

  if (db) {
    try {
      const q = query(collection(db, "articles"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      snap.forEach(d => articles.push({ id: d.id, ...d.data() }));
    } catch (e) {
      console.warn("Erreur chargement articles Firestore :", e);
    }
  }

  if (articles.length === 0) {
    articles = JSON.parse(localStorage.getItem('fxlab_articles')) || [];
  }

  const renderArticleCard = (a) => {
    const hasImage = a.image && a.image.trim() !== '' && !a.image.includes('Fxlab.svg');
    const imageHtml = hasImage 
      ? `<img src="${a.image}" alt="${a.title}" class="article-banner" loading="lazy">` 
      : '';
    
    const formattedDate = a.createdAt 
      ? new Date(a.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
      : 'Récemment';

    return `
      <article class="article-card">
        ${imageHtml}
        <div class="article-inner">
          <div class="article-meta-row">
            <span class="article-tag">${a.badge || 'Annonce officielle'}</span>
            <span class="article-date">📅 ${formattedDate}</span>
          </div>
          <h4>${a.title}</h4>
          <p>${a.content}</p>
          <div class="article-author-tag">
            <span>✍️ Rédigé par <strong>${a.author || 'L\'équipe FXLab'}</strong> (Admin)</span>
          </div>
        </div>
      </article>
    `;
  };

  if (newsGrid) {
    if (articles.length === 0) {
      newsGrid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 50px 20px; background: #0c0e12; border-radius: 16px; border: 1px dashed var(--card-border);">
          <p style="font-size: 1.2rem; color: #fff; margin-bottom: 8px;">Aucun article publié pour le moment</p>
          <p style="color: var(--muted); margin: 0;">L'administrateur publiera prochainement les actualités et annonces officielles.</p>
        </div>
      `;
    } else {
      newsGrid.innerHTML = articles.map(renderArticleCard).join('');
    }
  }

  if (homeGrid) {
    if (articles.length === 0) {
      homeGrid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 40px; background: #0c0e12; border-radius: 16px; border: 1px dashed var(--card-border);">
          <p style="font-size: 1.1rem; color: #fff; margin-bottom: 6px;">Aucun article publié pour le moment</p>
          <p style="color: var(--muted); margin: 0;">Les prochaines annonces et astuces apparaîtront ici.</p>
        </div>
      `;
    } else {
      homeGrid.innerHTML = articles.slice(0, 2).map(renderArticleCard).join('');
    }
  }
}
window.loadArticles = loadArticles;

window.handleCreateArticle = async function (e) {
  e.preventDefault();
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!isAdminUser(currentUser)) {
    alert("Seul l'administrateur (roman.ferriere4@gmail.com) peut publier des articles.");
    return;
  }

  const title = document.getElementById('artTitle').value.trim();
  const badge = document.getElementById('artBadge').value.trim() || 'Mise à jour';
  const image = document.getElementById('artImage').value.trim() || '';
  const content = document.getElementById('artContent').value.trim();

  const articleData = {
    title,
    badge,
    image,
    content,
    author: currentUser.displayName || 'Administrateur',
    authorEmail: currentUser.email,
    createdAt: new Date().toISOString()
  };

  try {
    if (db) {
      await addDoc(collection(db, "articles"), articleData);
    } else {
      const list = JSON.parse(localStorage.getItem('fxlab_articles')) || [];
      list.unshift(articleData);
      localStorage.setItem('fxlab_articles', JSON.stringify(list));
    }

    if (window.showToast) window.showToast("Article publié avec succès ! 📰");
    document.getElementById('createArticleForm').reset();
    document.getElementById('adminPostArticleBox').style.display = 'none';
    loadArticles();
  } catch (err) {
    alert("Erreur lors de la publication de l'article : " + err.message);
  }
};

// ==================== GESTION DU WIKI COMMUNAUTAIRE (DISCUSSIONS) ====================
let currentWikiFilter = 'all';

async function loadWikiDiscussions() {
  const container = document.getElementById('wikiDiscussionsList');
  if (!container) return;

  let discussions = [];
  if (db) {
    try {
      const q = query(collection(db, "wiki_discussions"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      snap.forEach(d => discussions.push({ id: d.id, ...d.data() }));
    } catch (e) {
      console.warn("Erreur lecture wiki Firestore :", e);
    }
  }

  if (discussions.length === 0) {
    discussions = JSON.parse(localStorage.getItem('fxlab_wiki_discussions')) || [];
  }

  const filtered = currentWikiFilter === 'all' 
    ? discussions 
    : discussions.filter(d => d.category === currentWikiFilter);

  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 40px; background: #0c0e12; border-radius: 16px; border: 1px dashed var(--card-border);">
        <p style="font-size: 1.15rem; color: #fff; margin-bottom: 6px;">Aucune discussion dans cette catégorie</p>
        <p style="color: var(--muted); margin: 0 0 16px;">Lancez le premier sujet pour échanger avec les autres créateurs !</p>
        <button class="btn-primary" onclick="toggleWikiCreateForm()" style="display:inline-flex;width:auto;">Créer une discussion</button>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(d => {
    const repliesCount = (d.replies || []).length;
    return `
      <div class="wiki-card" style="background:#101217; border:1px solid var(--card-border); border-radius:16px; padding:20px; margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <span class="badge-tag" style="background:rgba(0,255,255,0.1); border-color:rgba(0,255,255,0.3); color:var(--accent);"># ${d.category}</span>
          <span style="font-size:0.8rem; color:#7d8495;">Par <strong>${d.author || 'Anonyme'}</strong></span>
        </div>
        <h4 style="margin:0 0 8px; font-size:1.2rem; color:#fff;">${d.title}</h4>
        <p style="color:var(--muted); font-size:0.95rem; margin:0 0 14px; line-height:1.5;">${d.content}</p>
        
        <!-- Réponses existantes -->
        ${repliesCount > 0 ? `
          <div style="background:#090a0e; border-radius:12px; padding:12px; margin-bottom:12px; border:1px solid rgba(255,255,255,0.05);">
            <div style="font-size:0.8rem; font-weight:700; color:var(--accent); margin-bottom:8px;">💬 Réponses (${repliesCount}) :</div>
            ${d.replies.map(r => `
              <div style="font-size:0.85rem; color:#cbd5e1; margin-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.04); padding-bottom:4px;">
                <strong style="color:#fff;">${r.author}:</strong> ${r.text}
              </div>
            `).join('')}
          </div>
        ` : ''}

        <!-- Formulaire de réponse rapide -->
        <div style="display:flex; gap:8px;">
          <input type="text" id="replyInput_${d.id}" placeholder="Répondre à cette discussion..." style="flex:1; padding:8px 12px; border-radius:8px; border:1px solid var(--card-border); background:#090a0e; color:#fff; font-size:0.85rem;">
          <button class="btn" onclick="handleReplyWiki('${d.id}')" style="padding:6px 14px; font-size:0.85rem;">Répondre</button>
        </div>
      </div>
    `;
  }).join('');
}
window.loadWikiDiscussions = loadWikiDiscussions;

window.filterWikiCategory = function(cat, btn) {
  currentWikiFilter = cat;
  document.querySelectorAll('.wiki-filter-btn').forEach(b => b.classList.toggle('active', b === btn));
  loadWikiDiscussions();
};

window.handleCreateWikiDiscussion = async function (e) {
  e.preventDefault();
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!currentUser) {
    alert("Vous devez être connecté pour ouvrir un sujet de discussion.");
    return;
  }

  const category = document.getElementById('wikiCategory').value;
  const title = document.getElementById('wikiTitle').value.trim();
  const content = document.getElementById('wikiContent').value.trim();

  const discData = {
    category,
    title,
    content,
    author: currentUser.displayName || 'Créateur',
    downloads: 0,
    authorId: currentUser.uid,
    createdAt: new Date().toISOString(),
    replies: []
  };

  try {
    if (db) {
      await addDoc(collection(db, "wiki_discussions"), discData);
    } else {
      const list = JSON.parse(localStorage.getItem('fxlab_wiki_discussions')) || [];
      list.unshift({ ...discData, id: 'disc_' + Date.now() });
      localStorage.setItem('fxlab_wiki_discussions', JSON.stringify(list));
    }

    if (window.showToast) window.showToast("Discussion créée avec succès ! 💬");
    document.getElementById('createWikiForm').reset();
    document.getElementById('wikiCreateBox').style.display = 'none';
    loadWikiDiscussions();
  } catch (err) {
    alert("Erreur lors de la création de la discussion : " + err.message);
  }
};

window.handleReplyWiki = async function(discId) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!currentUser) {
    alert("Connectez-vous pour participer à la discussion !");
    return;
  }

  const input = document.getElementById('replyInput_' + discId);
  const text = input ? input.value.trim() : '';
  if (!text) return;

  const replyObj = {
    author: currentUser.displayName || 'Créateur',
    text: text,
    createdAt: new Date().toISOString()
  };

  try {
    if (db) {
      await updateDoc(doc(db, "wiki_discussions", discId), {
        replies: arrayUnion(replyObj)
      });
    }
    const list = JSON.parse(localStorage.getItem('fxlab_wiki_discussions')) || [];
    const target = list.find(d => d.id === discId);
    if (target) {
      if (!target.replies) target.replies = [];
      target.replies.push(replyObj);
      localStorage.setItem('fxlab_wiki_discussions', JSON.stringify(list));
    }

    if (window.showToast) window.showToast("Réponse ajoutée !");
    if (input) input.value = '';
    loadWikiDiscussions();
  } catch (err) {
    alert("Erreur de réponse : " + err.message);
  }
};

// ==================== RENDU DE LA PAGE ABONNEMENTS ====================
window.renderSubscriptionsPage = async function() {
  const grid = document.getElementById('subscriptionsGrid');
  if (!grid) return;

  const currentUser = auth ? auth.currentUser : localService.currentUser;
  let following = getFollowedUsers();
  if (currentUser) {
    const cleaned = following.filter(f => f.uid !== currentUser.uid);
    if (cleaned.length !== following.length) {
      following = cleaned;
      localStorage.setItem('fxlab_following', JSON.stringify(following));

  if (db && currentUser) {
    setDoc(doc(db, "users", currentUser.uid), { following }, { merge: true })
      .catch(err => console.warn("Erreur sync abonnements Firestore:", err));
  }
    }
  }

  if (following.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 50px 20px; background: #0c0e12; border-radius: 16px; border: 1px dashed var(--card-border);">
        <p style="font-size: 1.2rem; color: #fff; margin-bottom: 8px;">Vous ne suivez aucun créateur pour le moment</p>
        <p style="color: var(--muted); margin: 0 0 16px;">Explorez les presets ou visitez les profils pour vous abonner et retrouver leurs nouveautés ici !</p>
        <button class="btn-primary" onclick="navigateTo('presets')" style="display:inline-flex;width:auto;">Découvrir les presets</button>
      </div>
    `;
    return;
  }

  // Enrichir avec la photo de profil et le nombre d'abonnés depuis Firestore
  if (db) {
    let updated = false;
    await Promise.all(following.map(async (f) => {
      if (f.uid) {
        try {
          const snap = await getDoc(doc(db, "users", f.uid));
          if (snap.exists()) {
            const data = snap.data();
            if (!f.photoURL && data.photoURL) {
              f.photoURL = data.photoURL;
              updated = true;
            }
            f.subscribersCount = Math.max(0, data.subscribersCount || 0);
          }
        } catch (e) {
          console.warn("Erreur lecture infos créateur suivi:", e);
        }
      }
    }));
    if (updated) {
      localStorage.setItem('fxlab_following', JSON.stringify(following));

  if (db && currentUser) {
    setDoc(doc(db, "users", currentUser.uid), { following }, { merge: true })
      .catch(err => console.warn("Erreur sync abonnements Firestore:", err));
  }
    }
  }

  grid.innerHTML = following.map(f => {
    const safeName = (f.name || 'Créateur').replace(/'/g, "\\'");
    const initial = (f.name || 'C').charAt(0).toUpperCase();
    const avatarHtml = f.photoURL
      ? `<img src="${f.photoURL}" alt="${f.name}" onerror="this.outerHTML='<span>${initial}</span>'" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`
      : initial;
    const subCount = Math.max(0, f.subscribersCount || 0);
    return `
      <div class="partner" style="padding: 24px;">
        <div style="width: 72px; height: 72px; border-radius: 50%; background: #1e222e; border: 2px solid var(--accent); display: flex; align-items: center; justify-content: center; font-size: 1.8rem; margin: 0 auto 12px; font-weight:800; color:var(--accent); overflow:hidden;">
          ${avatarHtml}
        </div>
        <h4 style="margin: 0 0 4px; color: #fff;">${f.name}</h4>
        <p style="margin: 0 0 12px; font-size: 0.85rem; color: var(--muted);">${subCount} abonné${subCount > 1 ? 's' : ''}</p>
        <div style="display:flex; gap:8px; justify-content:center;">
          <button class="btn" onclick="navigateTo('profile','','${f.uid}')" style="font-size:0.8rem; padding:6px 12px;">Voir profil</button>
          <button class="btn" onclick="toggleFollowUser('${f.uid}','${safeName}',this)" style="font-size:0.8rem; padding:6px 10px; color:#ef4444; border-color:rgba(239,68,68,0.3);">Se désabonner</button>
        </div>
      </div>
    `;
  }).join('');
};

// Fonction globale pour rafraîchir le profil lors de la navigation SPA
window.refreshProfileView = function () {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  handlePageAuth(currentUser);
};

// Tableau de bord FXLab Studio synchronisé avec Firestore + LocalStorage
window.renderStudioDashboard = async function () {
  const totalPacksEl = document.getElementById('studioTotalPacks');
  const totalDownloadsEl = document.getElementById('studioTotalDownloads');
  const totalLikesEl = document.getElementById('studioTotalLikes');
  const totalSubsEl = document.getElementById('studioTotalSubs');
  const tbody = document.getElementById('studioPacksTableBody');

  const topTitle = document.getElementById('topPackTitle');
  const topDate = document.getElementById('topPackDate');
  const topDl = document.getElementById('topPackDownloads');
  const topConv = document.getElementById('topPackConv');

  const currentUser = auth ? auth.currentUser : localService.currentUser;
  let myPacks = [];
  let subsCount = 0;

  if (currentUser) {
    if (db) {
      try {
        const q = query(collection(db, "packs"), where("authorId", "==", currentUser.uid));
        const snap = await getDocs(q);
        snap.forEach((d) => myPacks.push({ id: d.id, ...d.data() }));
      } catch (e) {
        console.warn("Erreur lecture packs Studio Firestore:", e);
      }

      try {
        const userSnap = await getDoc(doc(db, "users", currentUser.uid));
        if (userSnap.exists()) {
          subsCount = Math.max(0, userSnap.data().subscribersCount || 0);
        }
      } catch (e) {
        console.warn("Erreur lecture abonnés Studio Firestore:", e);
      }
    }

    // Fusionner avec les éventuels packs locaux
    const localPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
    localPacks.filter(p => p.authorId === currentUser.uid).forEach(lp => {
      if (!myPacks.find(p => p.id === lp.id)) myPacks.push(lp);
    });

    if (subsCount === 0) {
      const subsMap = JSON.parse(localStorage.getItem('fxlab_creator_subs')) || {};
      subsCount = Math.max(0, subsMap[currentUser.uid] || 0);
    }
  }

  const packCount = myPacks.length;
  const downloadsCount = myPacks.reduce((acc, p) => acc + (p.downloads || 0), 0);

  const likesObj = JSON.parse(localStorage.getItem('fxlab_likes')) || {};
  let realLikesCount = 0;
  myPacks.forEach(p => {
    if (likesObj[p.id]) realLikesCount++;
  });

  if (totalPacksEl) totalPacksEl.textContent = packCount;
  if (totalDownloadsEl) totalDownloadsEl.textContent = downloadsCount;
  if (totalLikesEl) totalLikesEl.textContent = realLikesCount;
  if (totalSubsEl) totalSubsEl.textContent = subsCount;

  window._studioMyPacks = myPacks;
  renderStudioChartBars(myPacks, window._studioChartMetric || 'telechargements');

  if (myPacks.length > 0) {
    const sorted = [...myPacks].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    const last = sorted[0];
    if (topTitle) topTitle.textContent = last.title;
    if (topDate) topDate.textContent = 'Ajouté le ' + new Date(last.createdAt || Date.now()).toLocaleDateString('fr-FR');
    if (topDl) topDl.textContent = (last.downloads || 0).toString();
    if (topConv) topConv.textContent = (last.downloads || 0) > 0 ? '100%' : '0%';
  } else {
    if (topTitle) topTitle.textContent = "Aucun pack publié";
    if (topDate) topDate.textContent = "En attente";
    if (topDl) topDl.textContent = "0";
    if (topConv) topConv.textContent = "0%";
  }

  if (tbody) {
    if (myPacks.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align:center; padding:30px; color:var(--muted);">
            Vous n'avez pas encore publié de pack. Cliquez sur "+ Mettre en ligne un pack" pour commencer !
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = myPacks.map(p => {
        const dateStr = p.createdAt ? new Date(p.createdAt).toLocaleDateString('fr-FR') : 'Récemment';
        const dlNum = p.downloads || 0;
        return `
          <tr>
            <td style="display:flex; align-items:center; gap:12px;">
              <img src="${p.thumbnail}" alt="${p.title}" style="width:48px; height:32px; border-radius:6px; object-fit:cover;">
              <strong>${p.title}</strong>
            </td>
            <td><span class="badge-tag">${p.category}</span></td>
            <td>${dateStr}</td>
            <td style="color:#10b981; font-weight:700;">${dlNum} ⬇️</td>
            <td><span style="color:#10b981;">● En ligne</span></td>
            <td>
              <button type="button" class="btn" onclick="handleDeletePack('${p.id}')" style="padding:6px 10px; font-size:0.8rem; color:#ef4444; border-color:rgba(239,68,68,0.3);">🗑️ Supprimer</button>
            </td>
          </tr>
        `;
      }).join('');
    }
  }
};

// Calculer et afficher les barres des 7 derniers jours (Lun..Dim de la semaine courante)
function renderStudioChartBars(myPacks, metric) {
  const bars = document.querySelectorAll('.studio-bar');
  const now = new Date();
  const jsDay = now.getDay();
  const diffToMonday = jsDay === 0 ? 6 : jsDay - 1;
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() - diffToMonday);

  const dayTotals = [0, 0, 0, 0, 0, 0, 0];
  const isViews = metric === 'vues';

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    let sum = 0;
    myPacks.forEach(p => {
      const map = isViews ? p.viewsByDay : p.downloadsByDay;
      if (map && typeof map[key] === 'number') {
        sum += map[key];
      }
    });
    dayTotals[i] = sum;
  }

  // Repli si des téléchargements existaient avant le suivi par jour
  const totalSum = dayTotals.reduce((a, b) => a + b, 0);
  if (totalSum === 0 && !isViews) {
    const legacyTotal = myPacks.reduce((acc, p) => acc + (p.downloads || 0), 0);
    if (legacyTotal > 0) {
      dayTotals[diffToMonday] = legacyTotal;
    }
  }

  const maxVal = Math.max(1, ...dayTotals);
  bars.forEach((b, idx) => {
    const val = dayTotals[idx] || 0;
    if (val === 0) {
      b.style.height = '4px';
      b.setAttribute('data-val', '0');
      b.style.background = '#1a1e28';
    } else {
      b.style.height = Math.min(100, Math.max(15, Math.round((val / maxVal) * 100))) + '%';
      b.setAttribute('data-val', val.toString());
      b.style.background = isViews
        ? 'linear-gradient(180deg, #10b981, #059669)'
        : 'linear-gradient(180deg, var(--accent), #2563eb)';
    }
  });
}

window.switchChartTab = function (metric, btn) {
  window._studioChartMetric = metric;
  document.querySelectorAll('.studio-chart-tab').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderStudioChartBars(window._studioMyPacks || [], metric);
};
