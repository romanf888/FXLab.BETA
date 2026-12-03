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

async function toggleFollowUser(targetUid, targetName, btn, targetPhoto) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!currentUser) {
    alert("Connectez-vous pour vous abonner à un créateur !");
    return;
  }

  let following = getFollowedUsers();
  const index = following.findIndex(f => f.uid === targetUid);
  let isNowFollowing = false;

  if (index >= 0) {
    following.splice(index, 1);
    isNowFollowing = false;
  } else {
    if (currentUser.uid === targetUid) {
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

  if (btn) {
    btn.textContent = isNowFollowing ? 'Abonné ✓' : '+ S\'abonner';
    btn.classList.toggle('btn-primary', !isNowFollowing);
    btn.classList.toggle('btn', isNowFollowing);
  }

  if (db) {
    setDoc(doc(db, "users", currentUser.uid), { following }, { merge: true })
      .catch(err => console.warn("Erreur sync abonnements Firestore:", err));
  }

  // Calcul exact basé sur la liste réelle des UIDs abonnés (1 compte = max 1 abonné)
  let newCount = 0;
  if (db && targetUid) {
    try {
      const targetRef = doc(db, "users", targetUid);
      const snap = await getDoc(targetRef);
      let subsList = (snap.exists() && Array.isArray(snap.data().subscribers)) ? snap.data().subscribers : [];
      subsList = subsList.filter(uid => uid && uid !== targetUid && uid !== currentUser.uid);
      if (isNowFollowing) {
        subsList.push(currentUser.uid);
      }
      newCount = subsList.length;
      await setDoc(targetRef, {
        subscribers: subsList,
        subscribersCount: newCount
      }, { merge: true });
    } catch (err) {
      console.warn("Erreur MAJ abonnés Firestore:", err);
    }
  } else {
    const subsMap = JSON.parse(localStorage.getItem('fxlab_creator_subs')) || {};
    newCount = Math.max(0, (subsMap[targetUid] || 0) + (isNowFollowing ? 1 : -1));
  }

  const subsMap = JSON.parse(localStorage.getItem('fxlab_creator_subs')) || {};
  subsMap[targetUid] = newCount;
  localStorage.setItem('fxlab_creator_subs', JSON.stringify(subsMap));

  const subCountEl = document.getElementById('userSubCount');
  const urlParams = new URLSearchParams(window.location.hash.split('?')[1] || window.location.search);
  const viewingUid = urlParams.get('uid') || currentUser.uid;
  if (subCountEl && viewingUid === targetUid) {
    subCountEl.textContent = newCount;
  }

  document.querySelectorAll(`.pack-creator-row[data-author-id="${targetUid}"] .pack-sub-label`).forEach(el => {
    el.textContent = `${newCount} abonné${newCount > 1 ? 's' : ''}`;
  });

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
    const navInitial = (user.displayName || 'U').charAt(0).toUpperCase();
    const avatarHtml = user.photoURL 
      ? `<img src="${user.photoURL}" referrerpolicy="no-referrer" alt="${user.displayName || 'Profil'}" onerror="this.outerHTML='<span style=\\'width:36px;height:36px;border-radius:50%;background:rgba(0,255,255,0.15);color:var(--accent);display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:0.95rem;border:2px solid var(--accent);box-shadow:0 0 10px rgba(0,255,255,0.2);\\'>${navInitial}</span>'" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:2px solid var(--accent);display:block;box-shadow:0 0 10px rgba(0,255,255,0.3);transition:transform 0.2s ease;">`
      : `<span style="width:36px;height:36px;border-radius:50%;background:rgba(0,255,255,0.15);color:var(--accent);display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:0.95rem;border:2px solid var(--accent);box-shadow:0 0 10px rgba(0,255,255,0.2);">${navInitial}</span>`;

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
            <button class="create-menu-item" onclick="quickPublishCreatorPost()">
              <span>📝</span> Publier une actu profil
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
                ? `<img src="${user.photoURL}" referrerpolicy="no-referrer" alt="${user.displayName || 'Profil'}" onerror="this.outerHTML='<div class=\\'avatar-fallback\\'>${navInitial}</div>'">` 
                : `<div class="avatar-fallback">${navInitial}</div>`}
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
              ${isAdmin ? `
                <button class="profile-menu-btn" onclick="openAdminPanelFromMenu()" style="color:#fbbf24;">
                  <span class="icon">👑</span> Panel Admin
                </button>
              ` : ''}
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
    ? `<img src="${p.authorPhoto}" referrerpolicy="no-referrer" alt="${authorName}" onerror="this.outerHTML='<span style=\\'width:24px;height:24px;border-radius:50%;background:rgba(0,255,255,0.15);color:var(--accent);display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:0.72rem;border:1px solid var(--accent);flex-shrink:0;\\'>${initial}</span>'" style="width:24px;height:24px;border-radius:50%;object-fit:cover;border:1px solid var(--accent);flex-shrink:0;">`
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
    const curUser = auth ? auth.currentUser : localService.currentUser;
    allPacks.forEach(p => {
      const info = authorCache[p.authorId];
      if (info) {
        if (info.photoURL) p.authorPhoto = info.photoURL;
        p.authorSubs = Math.max(0, Array.isArray(info.subscribers) ? info.subscribers.length : (info.subscribersCount || 0));
      }
      if (!p.authorPhoto && curUser && p.authorId === curUser.uid && curUser.photoURL) {
        p.authorPhoto = curUser.photoURL;
      }
    });
  }

  // Injecter dans la liste des presets globaux
  window._allCommunityPacks = allPacks;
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
          <article class="card ${p.category} clickable-pack" onclick="if(!event.target.closest('button,a') && window.openModal) openModal('${p.id}')">
            <div class="thumb">
              <img src="${p.thumbnail}" alt="${loc.title}" loading="lazy">
              <span class="label">Communauté</span>
            </div>
            <div class="content">
              <h4 class="title" data-pack-title="${p.id}">${loc.title}</h4>
              ${renderCreatorRowHtml(p)}
              ${formatPackDatesHtml(p)}
              <p class="desc" data-pack-desc="${p.id}">${loc.desc}</p>
              <div class="compat-badges">${badgesHtml}</div>
              <div class="actions">
                <button type="button" class="btn-primary" onclick="event.stopPropagation(); if(window.requestPackDownload) requestPackDownload('${p.id}', '${(p.downloadUrl || '').replace(/'/g, "\\'")}')">${dlLabel}</button>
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
          // Vérifier si le compte est banni ou suspendu
          if (!isAdminUser(user)) {
            const isSuspended = data.status === 'suspended' && data.suspendedUntil && new Date(data.suspendedUntil) > new Date();
            if (data.status === 'banned' || data.ipBanned) {
              await signOut(auth);
              alert("Accès refusé : votre compte ou votre adresse IP a été banni(e) par l'administrateur.");
              return;
            }
            if (isSuspended) {
              const untilStr = new Date(data.suspendedUntil).toLocaleDateString('fr-FR');
              await signOut(auth);
              alert(`Votre compte est temporairement suspendu jusqu'au ${untilStr}.`);
              return;
            }
          }
          // Enregistrer la dernière IP publique (non bloquant)
          fetch('https://api.ipify.org?format=json').then(r => r.json()).then(async ipData => {
            if (ipData?.ip) {
              if (!isAdminUser(user)) {
                const ipSnap = await getDoc(doc(db, "banned_ips", ipData.ip.replace(/\./g, '_')));
                if (ipSnap.exists()) {
                  await signOut(auth);
                  alert("Accès refusé : votre adresse IP est bannie.");
                  return;
                }
              }
              setDoc(doc(db, "users", user.uid), { lastIp: ipData.ip }, { merge: true }).catch(() => {});
            }
          }).catch(() => {});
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
      const subCount = Math.max(0, Array.isArray(targetUser.subscribers) ? targetUser.subscribers.length : (targetUser.subscribersCount ?? subsMap[targetUid] ?? 0));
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
        avatarEl.innerHTML = `<img src="${pUrl}" referrerpolicy="no-referrer" alt="${displayName}" onerror="this.outerHTML='<span>${initial}</span>'">`;
      } else {
        avatarEl.innerHTML = initial;
      }
    }

    const bannerEl = document.getElementById('userBanner');
    if (bannerEl) {
      if (targetUser.bannerURL) {
        bannerEl.style.backgroundImage = `url('${targetUser.bannerURL}')`;
      } else {
        bannerEl.style.backgroundImage = '';
      }
    }

    if (socialsEl) {
      let socialsHtml = '';
      const ytSvg = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#FF0000" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"/><path fill="#FFFFFF" d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`;
      const dcSvg = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#5865F2" d="M20.317 4.3698a19.7913 19.7913 0 0 0-4.8851-1.5152.0741.0741 0 0 0-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 0 0-.0785-.037 19.7363 19.7363 0 0 0-4.8852 1.515.0699.0699 0 0 0-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 0 0 .0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 0 0 .0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 0 0-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 0 1-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 0 1 .0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 0 1 .0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 0 1-.0066.1276 12.2986 12.2986 0 0 1-1.873.8914.0766.0766 0 0 0-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 0 0 .0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 0 0 .0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 0 0-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z"/></svg>`;
      if (targetUser.youtube) {
        socialsHtml += `<a href="${targetUser.youtube}" target="_blank" rel="noopener" class="social-tag" style="display:inline-flex;align-items:center;gap:7px;">${ytSvg} YouTube</a>`;
      }
      if (targetUser.discord) {
        socialsHtml += `<span class="social-tag" style="display:inline-flex;align-items:center;gap:7px;">${dcSvg} ${targetUser.discord}</span>`;
      }
      socialsEl.innerHTML = socialsHtml;
    }

    if (isOwner) {
      const editPseudo = document.getElementById('editPseudo');
      const editAvatar = document.getElementById('editAvatar');
      const editBanner = document.getElementById('editBanner');
      const editBio = document.getElementById('editBio');
      const editYoutube = document.getElementById('editYoutube');
      const editDiscord = document.getElementById('editDiscord');

      if (editPseudo) editPseudo.value = targetUser.displayName || '';
      if (editAvatar) editAvatar.value = targetUser.photoURL || '';
      if (editBanner) editBanner.value = targetUser.bannerURL || '';
      if (editBio) editBio.value = targetUser.bio || '';
      if (editYoutube) editYoutube.value = targetUser.youtube || '';
      if (editDiscord) editDiscord.value = targetUser.discord || '';
    }
  } else if (nameEl) {
    nameEl.textContent = "Créateur inconnu";
  }

  loadCreatorProfilePosts(targetUid, targetUser, isOwner);
  loadCreatorWikiPosts(targetUid);
  loadCreatorPacks(targetUid);
}

window.switchProfileTab = function (tabName, btn) {
  document.querySelectorAll('#profileYtTabs .profile-yt-tab').forEach(b => b.classList.toggle('active', b === btn));
  ['home', 'packs', 'wiki', 'articles'].forEach(t => {
    const pane = document.getElementById('profileTab-' + t);
    if (pane) pane.style.display = t === tabName ? 'block' : 'none';
  });
};

async function loadCreatorWikiPosts(userId) {
  const container = document.getElementById('creatorWikiList');
  if (!container || !userId) return;

  let discussions = [];
  if (db) {
    try {
      const q = query(collection(db, "wiki_discussions"), where("authorId", "==", userId));
      const snap = await getDocs(q);
      snap.forEach(d => discussions.push({ id: d.id, ...d.data() }));
    } catch (e) {
      console.warn("Erreur lecture wiki profil:", e);
    }
  }
  if (discussions.length === 0) {
    const localList = JSON.parse(localStorage.getItem('fxlab_wiki_discussions')) || [];
    discussions = localList.filter(d => d.authorId === userId);
  }

  if (discussions.length === 0) {
    const emptyWiki = `
      <div style="text-align: center; padding: 32px; background: #0c0e12; border-radius: 16px; border: 1px dashed var(--card-border);">
        <p style="font-size: 1.05rem; color: #fff; margin-bottom: 6px;">Aucun post Wiki pour le moment</p>
        <p style="color: var(--muted); margin: 0;">Ce créateur n'a pas encore ouvert de discussion dans le Wiki Communautaire.</p>
      </div>
    `;
    container.innerHTML = emptyWiki;
    const homeWiki = document.getElementById('profileHomeWikiGrid');
    if (homeWiki) homeWiki.innerHTML = emptyWiki;
    return;
  }

  const renderWikiItem = (d) => `
    <div class="wiki-card" style="background:#101217; border:1px solid var(--card-border); border-radius:16px; padding:18px; margin-bottom:14px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <span class="badge-tag" style="background:rgba(0,255,255,0.1); border-color:rgba(0,255,255,0.3); color:var(--accent);"># ${d.category}</span>
        <span style="font-size:0.8rem; color:#7d8495;">💬 ${(d.replies || []).length} réponse(s)</span>
      </div>
      <h4 style="margin:0 0 8px; font-size:1.1rem; color:#fff;">${d.title}</h4>
      <p style="color:var(--muted); font-size:0.9rem; margin:0 0 12px;">${d.content}</p>
      <button type="button" class="btn" onclick="navigateTo('wiki')" style="padding:6px 12px; font-size:0.8rem;">Voir dans le Wiki</button>
    </div>
  `;

  container.innerHTML = discussions.map(renderWikiItem).join('');
  const homeWiki = document.getElementById('profileHomeWikiGrid');
  if (homeWiki) {
    homeWiki.innerHTML = discussions.slice(0, 2).map(renderWikiItem).join('');
  }
}

// ==================== ARTICLES PERSONNELS DU CRÉATEUR (UNIQUEMENT SUR LE PROFIL) ====================
window.toggleCreatorPostForm = function () {
  const box = document.getElementById('creatorPostBox');
  const editBox = document.getElementById('editProfileBox');
  const pubBox = document.getElementById('publishBox');
  if (editBox) editBox.style.display = 'none';
  if (pubBox) pubBox.style.display = 'none';
  if (!box) return;
  box.style.display = box.style.display === 'block' ? 'none' : 'block';
  if (box.style.display === 'block') box.scrollIntoView({ behavior: 'smooth' });
};

async function loadCreatorProfilePosts(userId, targetUser, isOwner) {
  const section = document.getElementById('creatorPostsSection');
  const listEl = document.getElementById('creatorPostsList');
  if (!section || !listEl || !userId) return;

  let posts = [];
  if (targetUser && Array.isArray(targetUser.profilePosts)) {
    posts = targetUser.profilePosts;
  } else {
    posts = JSON.parse(localStorage.getItem(`fxlab_profile_posts_${userId}`)) || [];
  }

  const homeArt = document.getElementById('profileHomeArticlesGrid');
  if (posts.length === 0) {
    const emptyArt = `
      <div style="text-align: center; padding: 32px; background: #0c0e12; border-radius: 16px; border: 1px dashed var(--card-border);">
        <p style="font-size: 1.05rem; color: #fff; margin-bottom: 6px;">Aucun article publié sur ce profil</p>
        <p style="color: var(--muted); margin: 0;">Les actus et tutoriels personnels du créateur apparaîtront ici.</p>
      </div>
    `;
    listEl.innerHTML = emptyArt;
    if (homeArt) homeArt.innerHTML = emptyArt;
    return;
  }

  section.style.display = 'block';
  const renderPost = (post) => {
    const dStr = post.createdAt ? new Date(post.createdAt).toLocaleDateString('fr-FR') : 'Récemment';
    const delBtn = isOwner
      ? `<button type="button" class="btn" onclick="handleDeleteCreatorPost('${post.id}')" style="padding:4px 10px; font-size:0.75rem; color:#ef4444; border-color:rgba(239,68,68,0.3);">🗑️ Supprimer</button>`
      : '';
    return `
      <article class="article-card">
        <div class="article-inner">
          <div class="article-meta-row">
            <span class="article-tag">${post.tag || 'Actu Créateur'}</span>
            <span class="article-date">📅 ${dStr}</span>
          </div>
          <h4>${post.title}</h4>
          <p>${post.content}</p>
          ${delBtn ? `<div style="margin-top:10px;">${delBtn}</div>` : ''}
        </div>
      </article>
    `;
  };
  listEl.innerHTML = posts.map(renderPost).join('');
  if (homeArt) {
    homeArt.innerHTML = posts.slice(0, 2).map(renderPost).join('');
  }
}

window.handleCreateCreatorPost = async function (e) {
  e.preventDefault();
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!currentUser) return;

  const title = document.getElementById('creatorPostTitle')?.value.trim();
  const tag = document.getElementById('creatorPostTag')?.value.trim() || 'Actu Créateur';
  const content = document.getElementById('creatorPostContent')?.value.trim();
  if (!title || !content) return;

  const newPost = {
    id: 'cpost_' + Date.now(),
    title,
    tag,
    content,
    createdAt: new Date().toISOString()
  };

  try {
    let posts = JSON.parse(localStorage.getItem(`fxlab_profile_posts_${currentUser.uid}`)) || [];
    if (db) {
      const snap = await getDoc(doc(db, "users", currentUser.uid));
      if (snap.exists() && Array.isArray(snap.data().profilePosts)) {
        posts = snap.data().profilePosts;
      }
      posts = [newPost, ...posts];
      await setDoc(doc(db, "users", currentUser.uid), { profilePosts: posts }, { merge: true });
    } else {
      posts = [newPost, ...posts];
    }
    localStorage.setItem(`fxlab_profile_posts_${currentUser.uid}`, JSON.stringify(posts));

    document.getElementById('createCreatorPostForm')?.reset();
    document.getElementById('creatorPostBox').style.display = 'none';
    if (window.showToast) window.showToast("Article publié sur votre profil ! 📝");
    handlePageAuth(currentUser);
  } catch (err) {
    alert("Erreur lors de la publication : " + err.message);
  }
};

window.handleDeleteCreatorPost = async function (postId) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!currentUser) return;

  try {
    let posts = JSON.parse(localStorage.getItem(`fxlab_profile_posts_${currentUser.uid}`)) || [];
    if (db) {
      const snap = await getDoc(doc(db, "users", currentUser.uid));
      if (snap.exists() && Array.isArray(snap.data().profilePosts)) {
        posts = snap.data().profilePosts;
      }
    }
    posts = posts.filter(p => p.id !== postId);
    if (db) {
      await setDoc(doc(db, "users", currentUser.uid), { profilePosts: posts }, { merge: true });
    }
    localStorage.setItem(`fxlab_profile_posts_${currentUser.uid}`, JSON.stringify(posts));
    if (window.showToast) window.showToast("Article du profil supprimé.");
    handlePageAuth(currentUser);
  } catch (err) {
    alert("Erreur suppression : " + err.message);
  }
};

// Mise à jour du profil utilisateur
window.handleUpdateProfile = async function (e) {
  e.preventDefault();
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!currentUser) return;

  const pseudo = document.getElementById('editPseudo').value.trim();
  const avatarUrl = document.getElementById('editAvatar').value.trim();
  const bannerUrl = (document.getElementById('editBanner')?.value || '').trim();
  const bio = document.getElementById('editBio').value.trim();
  const youtube = document.getElementById('editYoutube').value.trim();
  const discord = document.getElementById('editDiscord').value.trim();

  const updateData = {
    displayName: pseudo || currentUser.displayName,
    photoURL: avatarUrl || null,
    bannerURL: bannerUrl || null,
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

let currentProfileSort = 'recent';
let currentProfileOwnerId = null;

function formatPackDatesHtml(p) {
  const pubDate = p.createdAt ? new Date(p.createdAt).toLocaleDateString('fr-FR') : 'Récemment';
  const updDate = p.updatedAt ? new Date(p.updatedAt).toLocaleDateString('fr-FR') : null;
  return `
    <div class="pack-dates-row">
      <span>📅 Publié le ${pubDate}</span>
      ${updDate ? `<span>🔄 MAJ le ${updDate}</span>` : ''}
    </div>
  `;
}
window.formatPackDatesHtml = formatPackDatesHtml;

window.setProfilePackSort = function (mode, btn) {
  currentProfileSort = mode || 'recent';
  document.querySelectorAll('#profileSortTabs .filter-btn').forEach(b => b.classList.toggle('active', b === btn));
  renderCreatorPacksGrid(window._creatorPacksCache || [], currentProfileOwnerId);
};

function renderCreatorPacksGrid(packs, userId) {
  const grid = document.getElementById('userPacksGrid');
  if (!grid) return;

  if (!packs || packs.length === 0) {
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

  const renderCard = (p) => {
    const badgesHtml = (p.compatibility || []).map(c => `<span class="badge-tag">${c}</span>`).join('');
    const loc = window.getLocalizedPackText ? window.getLocalizedPackText(p) : { title: p.title, desc: p.desc };
    const dlLabel = window.t ? window.t('btn_download') : 'Télécharger';
    const editLabel = window.t ? window.t('btn_edit') : '✏️ Modifier';
    const delLabel = window.t ? window.t('btn_delete') : '🗑️ Supprimer';
    const manageHtml = canManage ? `
      <button type="button" class="btn" onclick="event.stopPropagation(); openEditPack('${p.id}')" style="padding:8px 12px; font-size:0.85rem;">${editLabel}</button>
      <button type="button" class="btn" onclick="event.stopPropagation(); handleDeletePack('${p.id}')" style="padding:8px 12px; font-size:0.85rem; color:#ef4444; border-color:rgba(239,68,68,0.3);">${delLabel}</button>
    ` : '';
    return `
      <article class="card ${p.category} clickable-pack" onclick="if(!event.target.closest('button,a') && window.openModal) openModal('${p.id}')">
        <div class="thumb">
          <img src="${p.thumbnail}" alt="${loc.title}" loading="lazy">
          <span class="label">Créateur</span>
        </div>
        <div class="content">
          <h4 class="title" data-pack-title="${p.id}">${loc.title}</h4>
          ${formatPackDatesHtml(p)}
          <p class="desc" data-pack-desc="${p.id}">${loc.desc}</p>
          <div class="compat-badges">${badgesHtml}</div>
          <div class="actions" style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-primary" onclick="event.stopPropagation(); if(window.requestPackDownload) requestPackDownload('${p.id}', '${(p.downloadUrl || '').replace(/'/g, "\\'")}')">${dlLabel}</button>
            ${manageHtml}
          </div>
        </div>
      </article>
    `;
  };

  const sorted = [...packs];
  if (currentProfileSort === 'name') {
    sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    grid.innerHTML = sorted.map(renderCard).join('');
  } else if (currentProfileSort === 'category') {
    const catLabels = {
      transitions: '✨ Effets & Transitions',
      packs: '🎬 Packs de montage',
      sons: '🎵 Sons & Musiques',
      polices: '🔤 Polices',
      images: '🖼️ Images & Miniature'
    };
    const grouped = {};
    sorted.forEach(p => {
      const cat = p.category || 'autres';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(p);
    });
    grid.innerHTML = Object.entries(grouped).map(([cat, items]) => `
      <h4 class="profile-category-group-title">${catLabels[cat] || cat} (${items.length})</h4>
      ${items.map(renderCard).join('')}
    `).join('');
  } else {
    sorted.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    grid.innerHTML = sorted.map(renderCard).join('');
  }
}

async function loadCreatorPacks(userId) {
  const grid = document.getElementById('userPacksGrid');
  const countEl = document.getElementById('userPackCount');
  if (!grid) return;

  currentProfileOwnerId = userId;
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
  renderCreatorPacksGrid(packs, userId);

  const homeGrid = document.getElementById('profileHomePacksGrid');
  if (homeGrid) {
    if (packs.length === 0) {
      homeGrid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 40px; background: #0c0e12; border-radius: 16px; border: 1px dashed var(--card-border);">
          <p style="font-size: 1.05rem; color: #fff; margin-bottom: 6px;">Aucun pack publié pour le moment</p>
          <p style="color: var(--muted); margin: 0;">Les dernières créations apparaîtront ici.</p>
        </div>
      `;
    } else {
      const recent = [...packs].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 3);
      const dlLabel = window.t ? window.t('btn_download') : 'Télécharger';
      homeGrid.innerHTML = recent.map(p => {
        const loc = window.getLocalizedPackText ? window.getLocalizedPackText(p) : { title: p.title, desc: p.desc };
        return `
          <article class="card ${p.category} clickable-pack" onclick="if(!event.target.closest('button,a') && window.openModal) openModal('${p.id}')">
            <div class="thumb">
              <img src="${p.thumbnail}" alt="${loc.title}" loading="lazy">
              <span class="label">Créateur</span>
            </div>
            <div class="content">
              <h4 class="title" data-pack-title="${p.id}">${loc.title}</h4>
              ${formatPackDatesHtml(p)}
              <p class="desc" data-pack-desc="${p.id}">${loc.desc}</p>
              <div class="actions">
                <button type="button" class="btn-primary" onclick="event.stopPropagation(); if(window.requestPackDownload) requestPackDownload('${p.id}', '${(p.downloadUrl || '').replace(/'/g, "\\'")}')">${dlLabel}</button>
              </div>
            </div>
          </article>
        `;
      }).join('');
    }
  }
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
    if (window.renderAdminPanel) window.renderAdminPanel();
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
    loadArticles();
    if (window.renderAdminPanel) window.renderAdminPanel();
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

// ==================== RECHERCHE UTILISATEURS INSCRITS (ABONNEMENTS) ====================
async function loadAllRegisteredUsers(forceRefresh = false) {
  if (window._allUsersCache && !forceRefresh) return window._allUsersCache;
  let users = [];
  if (db) {
    try {
      const snap = await getDocs(collection(db, "users"));
      snap.forEach(d => {
        const data = d.data();
        if (data && (data.displayName || data.email)) {
          users.push({ uid: d.id, ...data });
        }
      });
    } catch (e) {
      console.warn("Erreur lecture liste utilisateurs Firestore:", e);
    }
  }
  const localUsers = JSON.parse(localStorage.getItem('fxlab_users')) || [];
  localUsers.forEach(lu => {
    if (!users.find(u => u.uid === lu.uid)) {
      users.push(lu);
    }
  });
  window._allUsersCache = users;
  return users;
}

window.handleCreatorSearch = async function (rawQuery) {
  const resultsBox = document.getElementById('creatorSearchResults');
  if (!resultsBox) return;
  const q = (rawQuery || '').trim().toLowerCase();

  if (!q) {
    resultsBox.style.display = 'none';
    resultsBox.innerHTML = '';
    return;
  }

  const users = await loadAllRegisteredUsers();
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  const following = getFollowedUsers();

  const matches = users
    .filter(u => {
      if (currentUser && u.uid === currentUser.uid) return false;
      const name = (u.displayName || '').toLowerCase();
      return name.includes(q);
    })
    .sort((a, b) => {
      const aStarts = (a.displayName || '').toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = (b.displayName || '').toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts || (a.displayName || '').localeCompare(b.displayName || '');
    })
    .slice(0, 12);

  resultsBox.style.display = 'flex';
  if (matches.length === 0) {
    resultsBox.innerHTML = `<div style="padding:14px; text-align:center; color:var(--muted); font-size:0.88rem;">Aucun utilisateur inscrit trouvé pour « ${rawQuery} ».</div>`;
    return;
  }

  resultsBox.innerHTML = matches.map(u => {
    const name = u.displayName || 'Créateur';
    const safeName = name.replace(/'/g, "\\'");
    const safePhoto = (u.photoURL || '').replace(/'/g, "\\'");
    const initial = name.charAt(0).toUpperCase();
    const subCount = Math.max(0, Array.isArray(u.subscribers) ? u.subscribers.length : (u.subscribersCount || 0));
    const isFollowed = following.some(f => f.uid === u.uid);
    const avatarHtml = u.photoURL
      ? `<img src="${u.photoURL}" referrerpolicy="no-referrer" alt="${name}" onerror="this.outerHTML='<span style=\\'width:38px;height:38px;border-radius:50%;background:rgba(0,255,255,0.15);color:var(--accent);display:inline-flex;align-items:center;justify-content:center;font-weight:800;border:1.5px solid var(--accent);flex-shrink:0;\\'>${initial}</span>'" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:1.5px solid var(--accent);flex-shrink:0;">`
      : `<span style="width:38px;height:38px;border-radius:50%;background:rgba(0,255,255,0.15);color:var(--accent);display:inline-flex;align-items:center;justify-content:center;font-weight:800;border:1.5px solid var(--accent);flex-shrink:0;">${initial}</span>`;

    return `
      <div class="creator-search-item">
        <div style="display:flex; align-items:center; gap:10px; min-width:0; cursor:pointer;" onclick="navigateTo('profile','','${u.uid}')">
          ${avatarHtml}
          <div style="min-width:0;">
            <div style="color:#fff; font-weight:700; font-size:0.92rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${name}</div>
            <div style="color:var(--muted); font-size:0.75rem;">${subCount} abonné${subCount > 1 ? 's' : ''}</div>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-shrink:0;">
          <button type="button" class="btn" onclick="navigateTo('profile','','${u.uid}')" style="padding:6px 10px; font-size:0.78rem;">Voir profil</button>
          <button type="button" class="${isFollowed ? 'btn' : 'btn-primary'}" onclick="toggleFollowUser('${u.uid}', '${safeName}', this, '${safePhoto}')" style="padding:6px 12px; font-size:0.78rem;">
            ${isFollowed ? 'Abonné ✓' : '+ S\'abonner'}
          </button>
        </div>
      </div>
    `;
  }).join('');
};

document.addEventListener('click', (e) => {
  const box = document.getElementById('creatorSearchResults');
  if (box && !e.target.closest('.creator-search-box')) {
    box.style.display = 'none';
  }
});

// ==================== RENDU DE LA PAGE ABONNEMENTS ====================
window.renderSubscriptionsPage = async function() {
  loadAllRegisteredUsers(true);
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
      ? `<img src="${f.photoURL}" referrerpolicy="no-referrer" alt="${f.name}" onerror="this.outerHTML='<span>${initial}</span>'" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`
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

// ==================== PARAMÈTRES COMPLETS DU COMPTE ====================
window.loadAccountSettings = async function () {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  const langSel = document.getElementById('settingsLangSelect');
  if (langSel && window.getCurrentLang) {
    langSel.value = window.getCurrentLang();
  }

  if (!currentUser) return;

  let userData = {
    displayName: currentUser.displayName || '',
    email: currentUser.email || '',
    photoURL: currentUser.photoURL || '',
    bio: currentUser.bio || ''
  };

  if (db) {
    try {
      const snap = await getDoc(doc(db, "users", currentUser.uid));
      if (snap.exists()) {
        userData = { ...userData, ...snap.data() };
      }
    } catch (e) {
      console.warn("Erreur lecture paramètres Firestore:", e);
    }
  } else {
    const localData = await localService.getUser(currentUser.uid);
    if (localData) userData = { ...userData, ...localData };
  }

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val || '';
  };

  setVal('setPseudo', userData.displayName);
  setVal('setEmail', userData.email);
  setVal('setFirstName', userData.firstName);
  setVal('setLastName', userData.lastName);
  setVal('setPhone', userData.phone);
  setVal('setAvatar', userData.photoURL);
  setVal('setYoutube', userData.youtube);
  setVal('setDiscord', userData.discord);
  setVal('setBio', userData.bio);

  const badge = document.getElementById('settingsRoleBadge');
  if (badge) {
    const isAdmin = isAdminUser(currentUser);
    badge.innerHTML = isAdmin
      ? (window.t ? window.t('profile_admin') : '👑 Administrateur')
      : (window.t ? window.t('profile_member') : 'Membre créateur');
    badge.style.borderColor = isAdmin ? '#fbbf24' : 'rgba(255,255,255,0.1)';
    badge.style.color = isAdmin ? '#fbbf24' : 'inherit';
  }
};

window.handleSaveAccountSettings = async function (e) {
  e.preventDefault();
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!currentUser) {
    alert("Vous devez être connecté pour modifier vos paramètres.");
    return;
  }

  const getVal = (id) => (document.getElementById(id)?.value || '').trim();
  const displayName = getVal('setPseudo') || currentUser.displayName || 'Créateur';
  const email = getVal('setEmail') || currentUser.email || '';
  const firstName = getVal('setFirstName');
  const lastName = getVal('setLastName');
  const phone = getVal('setPhone');
  const photoURL = getVal('setAvatar');
  const youtube = getVal('setYoutube');
  const discord = getVal('setDiscord');
  const bio = getVal('setBio');

  const updates = {
    displayName,
    email,
    firstName,
    lastName,
    phone,
    photoURL,
    youtube,
    discord,
    bio,
    updatedAt: new Date().toISOString()
  };

  try {
    if (auth && auth.currentUser) {
      await updateProfile(auth.currentUser, {
        displayName,
        photoURL: photoURL || null
      });
    }
    if (db) {
      await setDoc(doc(db, "users", currentUser.uid), updates, { merge: true });
    } else {
      await localService.updateUser(currentUser.uid, updates);
    }

    currentUser.displayName = displayName;
    currentUser.photoURL = photoURL;
    currentUser.bio = bio;

    updateNavUI(currentUser);
    handlePageAuth(currentUser);
    if (window.showToast) window.showToast("Paramètres du compte enregistrés ! ⚙️");
  } catch (err) {
    alert("Erreur lors de l'enregistrement des paramètres : " + err.message);
  }
};

// Envoi du formulaire Contact (Firestore + email vers romanferriere4@gmail.com)
window.handleContactSubmit = async function (e) {
  e.preventDefault();
  const name = document.getElementById('contact-nom')?.value.trim();
  const email = document.getElementById('contact-email')?.value.trim();
  const subject = document.getElementById('contact-subject')?.value || 'Autre';
  const message = document.getElementById('contact-message')?.value.trim();

  if (!name || !email || !message) return;

  const submitBtn = document.querySelector('#contactForm button[type="submit"]');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Envoi en cours...";
  }

  const currentUser = auth ? auth.currentUser : localService.currentUser;
  const payload = {
    name,
    email,
    subject,
    message,
    uid: currentUser ? currentUser.uid : null,
    createdAt: new Date().toISOString()
  };

  try {
    // 1. Sauvegarde immédiate dans Firestore / localStorage
    if (db) {
      await addDoc(collection(db, "contacts"), payload);
    } else {
      const list = JSON.parse(localStorage.getItem('fxlab_contacts')) || [];
      list.unshift(payload);
      localStorage.setItem('fxlab_contacts', JSON.stringify(list));
    }

    // 2. Envoi direct via FormSubmit (clé sécurisée activée, timeout 15s)
    let sentViaApi = false;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const mailRes = await fetch("https://formsubmit.co/ajax/e00fc760a2f250c1e93d5faaf1f488f", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({
          _subject: `[FXLab Contact] ${subject} — de ${name}`,
          _replyto: email,
          Nom: name,
          Email: email,
          Sujet: subject,
          Message: message
        })
      });
      clearTimeout(timer);
      if (mailRes.ok) sentViaApi = true;
    } catch {
      sentViaApi = false;
    }

    // 3. Repli fiable si en local ou si l'API email ne répond pas : ouvrir le client mail pré-rempli
    if (!sentViaApi) {
      const mailSubject = encodeURIComponent(`[FXLab] ${subject} — ${name}`);
      const mailBody = encodeURIComponent(`De : ${name} (${email})\nSujet : ${subject}\n\n${message}`);
      window.location.href = `mailto:romanferriere4@gmail.com?subject=${mailSubject}&body=${mailBody}`;
    }

    document.getElementById('contactForm')?.reset();
    if (window.showToast) {
      window.showToast(sentViaApi
        ? "Email envoyé à romanferriere4@gmail.com ! ✉️"
        : "Message enregistré ! Votre messagerie s'ouvre vers romanferriere4@gmail.com ✉️");
    }
  } catch (err) {
    alert("Erreur lors de l'envoi du message : " + err.message);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Envoyer le message ✉️";
    }
  }
};

// ==================== PANEL ADMIN DÉDIÉ (ADMIN UNIQUEMENT) ====================
window.switchAdminTab = function (tabName, btn) {
  document.querySelectorAll('#adminTabsBar .profile-yt-tab').forEach(b => b.classList.toggle('active', b === btn));
  ['post', 'packs', 'articles', 'wiki', 'users'].forEach(t => {
    const pane = document.getElementById('adminTab-' + t);
    if (pane) pane.style.display = t === tabName ? 'block' : 'none';
  });
};

window.renderAdminPanel = async function () {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!isAdminUser(currentUser)) {
    if (window.location.hash === '#admin' && window.navigateTo) {
      window.navigateTo('home');
    }
    return;
  }

  // 1. Tous les packs
  let allPacks = [];
  if (db) {
    try {
      const snap = await getDocs(collection(db, "packs"));
      snap.forEach(d => allPacks.push({ id: d.id, ...d.data() }));
    } catch (e) { console.warn("Admin packs:", e); }
  }
  const localPacks = JSON.parse(localStorage.getItem('fxlab_community_packs')) || [];
  localPacks.forEach(lp => { if (!allPacks.find(p => p.id === lp.id)) allPacks.push(lp); });

  const packsBody = document.getElementById('adminAllPacksBody');
  const packsCount = document.getElementById('adminPacksCount');
  if (packsCount) packsCount.textContent = allPacks.length;
  if (packsBody) {
    packsBody.innerHTML = allPacks.length === 0
      ? `<tr><td colspan="5" style="text-align:center; padding:24px; color:var(--muted);">Aucun pack publié.</td></tr>`
      : allPacks.map(p => `
        <tr>
          <td><strong>${p.title}</strong></td>
          <td>${p.author || 'Créateur'}</td>
          <td><span class="badge-tag">${p.category}</span></td>
          <td style="color:#10b981; font-weight:700;">${p.downloads || 0} ⬇️</td>
          <td><button type="button" class="btn" onclick="handleDeletePack('${p.id}')" style="padding:5px 10px; font-size:0.78rem; color:#ef4444; border-color:rgba(239,68,68,0.3);">🗑️ Supprimer</button></td>
        </tr>
      `).join('');
  }

  // 2. Tous les articles officiels
  let articles = [];
  if (db) {
    try {
      const snap = await getDocs(query(collection(db, "articles"), orderBy("createdAt", "desc")));
      snap.forEach(d => articles.push({ id: d.id, ...d.data() }));
    } catch (e) { console.warn("Admin articles:", e); }
  }
  if (articles.length === 0) {
    articles = JSON.parse(localStorage.getItem('fxlab_articles')) || [];
  }

  const artBody = document.getElementById('adminAllArticlesBody');
  const artCount = document.getElementById('adminArticlesCount');
  if (artCount) artCount.textContent = articles.length;
  if (artBody) {
    artBody.innerHTML = articles.length === 0
      ? `<tr><td colspan="4" style="text-align:center; padding:24px; color:var(--muted);">Aucun article officiel.</td></tr>`
      : articles.map(a => `
        <tr>
          <td><strong>${a.title}</strong></td>
          <td><span class="badge-tag">${a.badge || 'Annonce'}</span></td>
          <td>${a.createdAt ? new Date(a.createdAt).toLocaleDateString('fr-FR') : 'Récemment'}</td>
          <td><button type="button" class="btn" onclick="handleDeleteAdminArticle('${a.id}')" style="padding:5px 10px; font-size:0.78rem; color:#ef4444; border-color:rgba(239,68,68,0.3);">🗑️ Supprimer</button></td>
        </tr>
      `).join('');
  }

  // 3. Toutes les discussions Wiki
  let discussions = [];
  if (db) {
    try {
      const snap = await getDocs(query(collection(db, "wiki_discussions"), orderBy("createdAt", "desc")));
      snap.forEach(d => discussions.push({ id: d.id, ...d.data() }));
    } catch (e) { console.warn("Admin wiki:", e); }
  }
  if (discussions.length === 0) {
    discussions = JSON.parse(localStorage.getItem('fxlab_wiki_discussions')) || [];
  }

  const wikiBody = document.getElementById('adminAllWikiBody');
  const wikiCount = document.getElementById('adminWikiCount');
  if (wikiCount) wikiCount.textContent = discussions.length;
  if (wikiBody) {
    wikiBody.innerHTML = discussions.length === 0
      ? `<tr><td colspan="5" style="text-align:center; padding:24px; color:var(--muted);">Aucune discussion Wiki.</td></tr>`
      : discussions.map(d => `
        <tr>
          <td><strong>${d.title}</strong></td>
          <td>${d.author || 'Anonyme'}</td>
          <td><span class="badge-tag">${d.category}</span></td>
          <td>${(d.replies || []).length}</td>
          <td><button type="button" class="btn" onclick="handleDeleteAdminWiki('${d.id}')" style="padding:5px 10px; font-size:0.78rem; color:#ef4444; border-color:rgba(239,68,68,0.3);">🗑️ Supprimer</button></td>
        </tr>
      `).join('');
  }

  // 4. Tous les utilisateurs inscrits
  const allUsers = await loadAllRegisteredUsers(true);
  const usersBody = document.getElementById('adminAllUsersBody');
  const usersCount = document.getElementById('adminUsersCount');
  if (usersCount) usersCount.textContent = allUsers.length;
  if (usersBody) {
    usersBody.innerHTML = allUsers.length === 0
      ? `<tr><td colspan="5" style="text-align:center; padding:24px; color:var(--muted);">Aucun utilisateur inscrit.</td></tr>`
      : allUsers.map(u => {
        const isTargetAdmin = isAdminUser(u);
        let statusHtml = '<span style="color:#10b981;">● Actif</span>';
        if (u.ipBanned) {
          statusHtml = '<span style="color:#ef4444; font-weight:700;">🌐 IP Bannie</span>';
        } else if (u.status === 'banned') {
          statusHtml = '<span style="color:#ef4444; font-weight:700;">🚫 Banni</span>';
        } else if (u.status === 'suspended' && u.suspendedUntil && new Date(u.suspendedUntil) > new Date()) {
          statusHtml = `<span style="color:#f59e0b; font-weight:700;">⏳ Suspendu (${new Date(u.suspendedUntil).toLocaleDateString('fr-FR')})</span>`;
        }
        const safeIp = (u.lastIp || '').replace(/'/g, "\\'");
        const actionsHtml = isTargetAdmin
          ? `<span style="color:#fbbf24; font-size:0.8rem;">👑 Admin protégé</span>`
          : `
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn" onclick="adminSuspendUser('${u.uid}')" style="padding:4px 8px; font-size:0.75rem; color:#f59e0b; border-color:rgba(245,158,11,0.35);">⏳ Suspendre</button>
              <button type="button" class="btn" onclick="adminBanUser('${u.uid}')" style="padding:4px 8px; font-size:0.75rem; color:#ef4444; border-color:rgba(239,68,68,0.35);">🚫 Ban</button>
              <button type="button" class="btn" onclick="adminBanIpUser('${u.uid}', '${safeIp}')" style="padding:4px 8px; font-size:0.75rem; color:#ef4444; border-color:rgba(239,68,68,0.35);">🌐 Ban IP</button>
              <button type="button" class="btn" onclick="adminUnbanUser('${u.uid}', '${safeIp}')" style="padding:4px 8px; font-size:0.75rem; color:#10b981; border-color:rgba(16,185,129,0.35);">✅ Réactiver</button>
            </div>
          `;
        return `
          <tr>
            <td><strong>${u.displayName || 'Créateur'}</strong></td>
            <td style="font-size:0.82rem; color:var(--muted);">${u.email || '-'}</td>
            <td style="font-size:0.8rem; font-family:monospace;">${u.lastIp || 'Inconnue'}</td>
            <td>${statusHtml}</td>
            <td>${actionsHtml}</td>
          </tr>
        `;
      }).join('');
  }
};

window.adminSuspendUser = async function (uid) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!isAdminUser(currentUser)) return;
  const daysStr = prompt("Durée de la suspension temporaire (en jours) :", "7");
  const days = parseInt(daysStr, 10);
  if (!days || days <= 0) return;

  const until = new Date();
  until.setDate(until.getDate() + days);
  try {
    if (db) {
      await setDoc(doc(db, "users", uid), { status: 'suspended', suspendedUntil: until.toISOString(), ipBanned: false }, { merge: true });
    }
    if (window.showToast) window.showToast(`Compte suspendu pour ${days} jour(s). ⏳`);
    renderAdminPanel();
  } catch (err) {
    alert("Erreur suspension : " + err.message);
  }
};

window.adminBanUser = async function (uid) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!isAdminUser(currentUser)) return;
  if (!confirm("Bannir définitivement ce compte ?")) return;
  try {
    if (db) {
      await setDoc(doc(db, "users", uid), { status: 'banned', suspendedUntil: null }, { merge: true });
    }
    if (window.showToast) window.showToast("Compte banni ! 🚫");
    renderAdminPanel();
  } catch (err) {
    alert("Erreur ban : " + err.message);
  }
};

window.adminBanIpUser = async function (uid, ip) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!isAdminUser(currentUser)) return;
  if (!ip) {
    alert("Aucune adresse IP enregistrée pour cet utilisateur pour le moment. Le compte sera banni.");
    return adminBanUser(uid);
  }
  if (!confirm(`Bannir définitivement l'adresse IP (${ip}) et le compte ?`)) return;
  try {
    if (db) {
      await setDoc(doc(db, "banned_ips", ip.replace(/\./g, '_')), { ip, uid, bannedAt: new Date().toISOString() });
      await setDoc(doc(db, "users", uid), { status: 'banned', ipBanned: true }, { merge: true });
    }
    if (window.showToast) window.showToast(`IP ${ip} et compte bannis ! 🌐`);
    renderAdminPanel();
  } catch (err) {
    alert("Erreur ban IP : " + err.message);
  }
};

window.adminUnbanUser = async function (uid, ip) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!isAdminUser(currentUser)) return;
  try {
    if (db) {
      await setDoc(doc(db, "users", uid), { status: 'active', suspendedUntil: null, ipBanned: false }, { merge: true });
      if (ip) {
        await deleteDoc(doc(db, "banned_ips", ip.replace(/\./g, '_'))).catch(() => {});
      }
    }
    if (window.showToast) window.showToast("Compte réactivé ! ✅");
    renderAdminPanel();
  } catch (err) {
    alert("Erreur réactivation : " + err.message);
  }
};

window.handleDeleteAdminArticle = async function (articleId) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!isAdminUser(currentUser)) return;
  if (!confirm("Supprimer cet article officiel ?")) return;
  try {
    if (db) await deleteDoc(doc(db, "articles", articleId));
    const list = (JSON.parse(localStorage.getItem('fxlab_articles')) || []).filter(a => a.id !== articleId);
    localStorage.setItem('fxlab_articles', JSON.stringify(list));
    if (window.showToast) window.showToast("Article supprimé !");
    loadArticles();
    renderAdminPanel();
  } catch (err) {
    alert("Erreur suppression article : " + err.message);
  }
};

window.handleDeleteAdminWiki = async function (discId) {
  const currentUser = auth ? auth.currentUser : localService.currentUser;
  if (!isAdminUser(currentUser)) return;
  if (!confirm("Supprimer cette discussion Wiki ?")) return;
  try {
    if (db) await deleteDoc(doc(db, "wiki_discussions", discId));
    const list = (JSON.parse(localStorage.getItem('fxlab_wiki_discussions')) || []).filter(d => d.id !== discId);
    localStorage.setItem('fxlab_wiki_discussions', JSON.stringify(list));
    if (window.showToast) window.showToast("Discussion Wiki supprimée !");
    loadWikiDiscussions();
    renderAdminPanel();
  } catch (err) {
    alert("Erreur suppression Wiki : " + err.message);
  }
};
