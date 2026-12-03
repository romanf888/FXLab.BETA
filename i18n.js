// Module d'internationalisation (i18n) & traduction automatique des packs (façon YouTube)
(function () {
  const SUPPORTED_LANGS = ['fr', 'en', 'es', 'de'];

  const DICT = {
    fr: {
      nav_home: 'Accueil',
      nav_presets: 'Presets',
      nav_news: 'Articles et mises à jour',
      nav_subs: 'Abonnements',
      nav_wiki: 'Wiki Communautaire',
      nav_about: 'À propos',
      nav_contact: 'Contact',
      hero_badge: 'Bibliothèque de ressources créatives gratuites',
      hero_title: 'Élevez vos montages<br>Effets, transitions, sons & plus...',
      hero_desc: 'Des presets et templates conçus pour tous vos logiciels de montage préférés. Un clic, c\'est téléchargé.',
      hero_cta: 'Explorer les presets ➔',
      hero_sub: 'Mises à jour régulières • Aucun abonnement requis • Aucune publicité',
      home_featured: 'À la une',
      home_catalog_btn: 'Voir tout le catalogue',
      home_news: 'Derniers articles & actus',
      home_all_news: 'Tous les articles',
      presets_badge: 'Télécharger des ressources créatives en illimité',
      presets_title: 'Découvrez tous les presets',
      presets_desc: 'Filtrez par type de ressource ou recherchez un effet pour trouver immédiatement ce qu\'il vous faut.',
      presets_search: 'Rechercher un preset, un logiciel, un auteur...',
      filter_all: 'Tout',
      filter_transitions: 'Effets & Transitions',
      filter_packs: 'Packs de montage',
      filter_sons: 'Sons & Musiques',
      filter_polices: 'Polices',
      filter_images: 'Images & Miniature',
      subs_badge: 'Vos créateurs favoris',
      subs_title: 'Mes Abonnements',
      subs_desc: 'Retrouvez en un clin d\'œil la liste des créateurs que vous suivez et leurs ressources.',
      wiki_badge: 'Espace d\'échange & discussions',
      wiki_title: 'Wiki Communautaire',
      wiki_desc: 'Discutez montage, logiciels, demandez des conseils ou partagez vos meilleures astuces avec les créateurs.',
      studio_badge: 'Tableau de bord créateur',
      studio_title: 'Bienvenue dans FXLab Studio',
      studio_desc: 'Analysez la portée de vos ressources de montage, la fidélité de votre communauté et vos téléchargements.',
      btn_download: 'Télécharger',
      btn_details: 'Détails',
      btn_subscribe: '+ S\'abonner',
      btn_subscribed: 'Abonné ✓',
      btn_edit: '✏️ Modifier',
      btn_delete: '🗑️ Supprimer',
      menu_profile: 'Accéder au profil',
      menu_studio: 'FXLab Studio',
      menu_settings: 'Paramètres du compte',
      menu_logout: 'Se déconnecter',
      menu_publish_pack: 'Publier un preset',
      menu_wiki_topic: 'Ouvrir un sujet Wiki',
      menu_publish_article: 'Publier un article',
      profile_no_bio: 'Ce créateur n\'a pas encore ajouté de bio.',
      profile_packs_published: 'pack(s) publié(s)',
      profile_subscribers: 'abonné(s)',
      profile_admin: '👑 Administrateur',
      profile_member: 'Membre créateur',
      profile_edit_btn: '⚙️ Modifier mon profil',
      profile_publish_btn: '+ Publier un pack',
      profile_logout_btn: 'Déconnexion',
      profile_published_heading: 'Packs publiés par ce créateur',
      settings_badge: 'Configuration',
      settings_title: 'Paramètres du compte',
      settings_desc: 'Gérez vos informations personnelles, vos préférences de langue et la sécurité de votre compte FXLab.',
      settings_lang_heading: 'Langue et préférences du site',
      settings_lang_label: 'Langue de l\'interface et des packs',
      settings_account_heading: 'Informations personnelles & Profil',
      settings_save_btn: 'Enregistrer les paramètres 💾'
    },
    en: {
      nav_home: 'Home',
      nav_presets: 'Presets',
      nav_news: 'News & Updates',
      nav_subs: 'Subscriptions',
      nav_wiki: 'Community Wiki',
      nav_about: 'About',
      nav_contact: 'Contact',
      hero_badge: 'Free creative resources library',
      hero_title: 'Elevate your edits<br>Effects, transitions, sounds & more...',
      hero_desc: 'Presets and templates built for all your favorite video editing software. One click to download.',
      hero_cta: 'Explore presets ➔',
      hero_sub: 'Regular updates • No subscription required • No ads',
      home_featured: 'Featured',
      home_catalog_btn: 'View full catalog',
      home_news: 'Latest articles & news',
      home_all_news: 'All articles',
      presets_badge: 'Download unlimited creative resources',
      presets_title: 'Discover all presets',
      presets_desc: 'Filter by resource type or search for an effect to find what you need instantly.',
      presets_search: 'Search a preset, software, author...',
      filter_all: 'All',
      filter_transitions: 'Effects & Transitions',
      filter_packs: 'Editing Packs',
      filter_sons: 'Sounds & Music',
      filter_polices: 'Fonts',
      filter_images: 'Images & Thumbnails',
      subs_badge: 'Your favorite creators',
      subs_title: 'My Subscriptions',
      subs_desc: 'Quickly find the creators you follow and their latest resources.',
      wiki_badge: 'Discussion & exchange space',
      wiki_title: 'Community Wiki',
      wiki_desc: 'Discuss editing, software, ask for advice or share your best tips with creators.',
      studio_badge: 'Creator Dashboard',
      studio_title: 'Welcome to FXLab Studio',
      studio_desc: 'Analyze the reach of your editing resources, community loyalty, and downloads.',
      btn_download: 'Download',
      btn_details: 'Details',
      btn_subscribe: '+ Subscribe',
      btn_subscribed: 'Subscribed ✓',
      btn_edit: '✏️ Edit',
      btn_delete: '🗑️ Delete',
      menu_profile: 'Go to profile',
      menu_studio: 'FXLab Studio',
      menu_settings: 'Account settings',
      menu_logout: 'Sign out',
      menu_publish_pack: 'Publish a preset',
      menu_wiki_topic: 'Open Wiki topic',
      menu_publish_article: 'Publish an article',
      profile_no_bio: 'This creator hasn\'t added a bio yet.',
      profile_packs_published: 'published pack(s)',
      profile_subscribers: 'subscriber(s)',
      profile_admin: '👑 Administrator',
      profile_member: 'Creator member',
      profile_edit_btn: '⚙️ Edit my profile',
      profile_publish_btn: '+ Publish a pack',
      profile_logout_btn: 'Sign out',
      profile_published_heading: 'Packs published by this creator',
      settings_badge: 'Configuration',
      settings_title: 'Account Settings',
      settings_desc: 'Manage your personal details, language preferences, and FXLab account security.',
      settings_lang_heading: 'Site Language & Preferences',
      settings_lang_label: 'Interface and packs language',
      settings_account_heading: 'Personal Info & Profile',
      settings_save_btn: 'Save settings 💾'
    },
    es: {
      nav_home: 'Inicio',
      nav_presets: 'Presets',
      nav_news: 'Artículos y noticias',
      nav_subs: 'Suscripciones',
      nav_wiki: 'Wiki Comunitaria',
      nav_about: 'Acerca de',
      nav_contact: 'Contacto',
      hero_badge: 'Biblioteca gratuita de recursos creativos',
      hero_title: 'Eleva tus ediciones<br>Efectos, transiciones, sonidos y más...',
      hero_desc: 'Presets y plantillas diseñadas para tus programas de edición favoritos. Un clic y listo.',
      hero_cta: 'Explorar presets ➔',
      hero_sub: 'Actualizaciones frecuentes • Sin suscripción • Sin anuncios',
      home_featured: 'Destacados',
      home_catalog_btn: 'Ver todo el catálogo',
      home_news: 'Últimos artículos y noticias',
      home_all_news: 'Todos los artículos',
      presets_badge: 'Descarga recursos creativos ilimitados',
      presets_title: 'Descubre todos los presets',
      presets_desc: 'Filtra por tipo de recurso o busca un efecto para encontrarlo al instante.',
      presets_search: 'Buscar un preset, programa, autor...',
      filter_all: 'Todo',
      filter_transitions: 'Efectos y Transiciones',
      filter_packs: 'Packs de edición',
      filter_sons: 'Sonidos y Música',
      filter_polices: 'Fuentes',
      filter_images: 'Imágenes y Miniaturas',
      subs_badge: 'Tus creadores favoritos',
      subs_title: 'Mis Suscripciones',
      subs_desc: 'Encuentra rápidamente a los creadores que sigues y sus recursos.',
      wiki_badge: 'Espacio de intercambio y debate',
      wiki_title: 'Wiki Comunitaria',
      wiki_desc: 'Habla de edición, programas, pide consejos o comparte tus mejores trucos.',
      studio_badge: 'Panel de creador',
      studio_title: 'Bienvenido a FXLab Studio',
      studio_desc: 'Analiza el alcance de tus recursos, la fidelidad de tu comunidad y tus descargas.',
      btn_download: 'Descargar',
      btn_details: 'Detalles',
      btn_subscribe: '+ Suscribirse',
      btn_subscribed: 'Suscrito ✓',
      btn_edit: '✏️ Editar',
      btn_delete: '🗑️ Eliminar',
      menu_profile: 'Ir al perfil',
      menu_studio: 'FXLab Studio',
      menu_settings: 'Configuración',
      menu_logout: 'Cerrar sesión',
      menu_publish_pack: 'Publicar un preset',
      menu_wiki_topic: 'Abrir tema Wiki',
      menu_publish_article: 'Publicar artículo',
      profile_no_bio: 'Este creador aún no ha añadido una biografía.',
      profile_packs_published: 'pack(s) publicado(s)',
      profile_subscribers: 'suscriptor(es)',
      profile_admin: '👑 Administrador',
      profile_member: 'Miembro creador',
      profile_edit_btn: '⚙️ Editar mi perfil',
      profile_publish_btn: '+ Publicar un pack',
      profile_logout_btn: 'Cerrar sesión',
      profile_published_heading: 'Packs publicados por este creador',
      settings_badge: 'Configuración',
      settings_title: 'Ajustes de la cuenta',
      settings_desc: 'Gestiona tus datos personales, el idioma del sitio y la seguridad de tu cuenta FXLab.',
      settings_lang_heading: 'Idioma y preferencias del sitio',
      settings_lang_label: 'Idioma de la interfaz y de los packs',
      settings_account_heading: 'Información personal y Perfil',
      settings_save_btn: 'Guardar ajustes 💾'
    },
    de: {
      nav_home: 'Startseite',
      nav_presets: 'Presets',
      nav_news: 'Artikel & Updates',
      nav_subs: 'Abonnements',
      nav_wiki: 'Community-Wiki',
      nav_about: 'Über uns',
      nav_contact: 'Kontakt',
      hero_badge: 'Kostenlose kreative Ressourcen-Bibliothek',
      hero_title: 'Verbessere deine Edits<br>Effekte, Übergänge, Sounds & mehr...',
      hero_desc: 'Presets und Vorlagen für deine Lieblings-Videoschnittprogramme. Ein Klick zum Herunterladen.',
      hero_cta: 'Presets entdecken ➔',
      hero_sub: 'Regelmäßige Updates • Kein Abo nötig • Keine Werbung',
      home_featured: 'Empfohlen',
      home_catalog_btn: 'Gesamten Katalog ansehen',
      home_news: 'Neueste Artikel & News',
      home_all_news: 'Alle Artikel',
      presets_badge: 'Unbegrenzt kreative Ressourcen laden',
      presets_title: 'Alle Presets entdecken',
      presets_desc: 'Filtere nach Ressourcentyp oder suche nach einem Effekt.',
      presets_search: 'Preset, Software oder Autor suchen...',
      filter_all: 'Alle',
      filter_transitions: 'Effekte & Übergänge',
      filter_packs: 'Editing-Packs',
      filter_sons: 'Sounds & Musik',
      filter_polices: 'Schriftarten',
      filter_images: 'Bilder & Thumbnails',
      subs_badge: 'Deine Lieblings-Creator',
      subs_title: 'Meine Abonnements',
      subs_desc: 'Finde schnell alle Creator, denen du folgst, und ihre Ressourcen.',
      wiki_badge: 'Diskussions- & Austauschbereich',
      wiki_title: 'Community-Wiki',
      wiki_desc: 'Diskutiere über Schnitt, Software, frag nach Tipps oder teile deine Tricks.',
      studio_badge: 'Creator-Dashboard',
      studio_title: 'Willkommen in FXLab Studio',
      studio_desc: 'Analysiere die Reichweite deiner Ressourcen, deine Community und Downloads.',
      btn_download: 'Herunterladen',
      btn_details: 'Details',
      btn_subscribe: '+ Abonnieren',
      btn_subscribed: 'Abonniert ✓',
      btn_edit: '✏️ Bearbeiten',
      btn_delete: '🗑️ Löschen',
      menu_profile: 'Zum Profil',
      menu_studio: 'FXLab Studio',
      menu_settings: 'Kontoeinstellungen',
      menu_logout: 'Abmelden',
      menu_publish_pack: 'Preset veröffentlichen',
      menu_wiki_topic: 'Wiki-Thema öffnen',
      menu_publish_article: 'Artikel veröffentlichen',
      profile_no_bio: 'Dieser Creator hat noch keine Bio hinzugefügt.',
      profile_packs_published: 'veröffentlichte(s) Pack(s)',
      profile_subscribers: 'Abonnent(en)',
      profile_admin: '👑 Administrator',
      profile_member: 'Creator-Mitglied',
      profile_edit_btn: '⚙️ Profil bearbeiten',
      profile_publish_btn: '+ Pack veröffentlichen',
      profile_logout_btn: 'Abmelden',
      profile_published_heading: 'Von diesem Creator veröffentlichte Packs',
      settings_badge: 'Konfiguration',
      settings_title: 'Kontoeinstellungen',
      settings_desc: 'Verwalte deine persönlichen Daten, Spracheinstellungen und die Sicherheit deines FXLab-Kontos.',
      settings_lang_heading: 'Sprache & Website-Einstellungen',
      settings_lang_label: 'Sprache der Oberfläche und Packs',
      settings_account_heading: 'Persönliche Daten & Profil',
      settings_save_btn: 'Einstellungen speichern 💾'
    }
  };

  function getCurrentLang() {
    const saved = localStorage.getItem('fxlab_lang');
    if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
    const navLang = (navigator.language || 'fr').slice(0, 2).toLowerCase();
    return SUPPORTED_LANGS.includes(navLang) ? navLang : 'fr';
  }
  window.getCurrentLang = getCurrentLang;

  function t(key) {
    const lang = getCurrentLang();
    return (DICT[lang] && DICT[lang][key]) || DICT.fr[key] || key;
  }
  window.t = t;

  function applyStaticTranslations() {
    const lang = getCurrentLang();
    document.documentElement.lang = lang;

    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      const val = t(key);
      if (val) el.innerHTML = val;
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      const val = t(key);
      if (val) el.setAttribute('placeholder', val);
    });

    const sel = document.getElementById('siteLangSelect');
    if (sel) sel.value = lang;
    const settingsSel = document.getElementById('settingsLangSelect');
    if (settingsSel) settingsSel.value = lang;
    const mobSel = document.getElementById('mobileLangSelect');
    if (mobSel) mobSel.value = lang;
  }
  window.applyStaticTranslations = applyStaticTranslations;

  window.setSiteLanguage = function (lang) {
    if (!SUPPORTED_LANGS.includes(lang)) lang = 'fr';
    localStorage.setItem('fxlab_lang', lang);
    applyStaticTranslations();

    if (window.refreshNavUI) window.refreshNavUI();
    if (window.loadAllCommunityPacks) window.loadAllCommunityPacks();
    if (window.refreshProfileView) window.refreshProfileView();
    if (window.renderSubscriptionsPage) window.renderSubscriptionsPage();
    if (window.renderStudioDashboard) window.renderStudioDashboard();
    if (window.showToast) {
      const labels = { fr: 'Français 🇫🇷', en: 'English 🇬🇧', es: 'Español 🇪🇸', de: 'Deutsch 🇩🇪' };
      window.showToast(`Langue : ${labels[lang] || lang}`);
    }
  };

  // Traduction automatique via MyMemory avec cache localStorage
  async function translateText(text, targetLang, sourceLang = 'fr') {
    if (!text || !text.trim() || targetLang === sourceLang) return text;
    const cacheKey = `${sourceLang}|${targetLang}|${text}`;
    const cache = JSON.parse(localStorage.getItem('fxlab_tr_cache')) || {};
    if (cache[cacheKey]) return cache[cacheKey];

    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${sourceLang}|${targetLang}`;
      const res = await fetch(url);
      const data = await res.json();
      const translated = data?.responseData?.translatedText;
      if (translated && translated.trim()) {
        cache[cacheKey] = translated;
        localStorage.setItem('fxlab_tr_cache', JSON.stringify(cache));
        return translated;
      }
    } catch (e) {
      console.warn('Traduction auto indisponible:', e);
    }
    return text;
  }
  window.translateText = translateText;

  // Générer automatiquement les traductions d'un pack lors de sa mise en ligne (façon YouTube)
  window.autoTranslatePackForm = async function () {
    const title = document.getElementById('packTitle')?.value.trim();
    const desc = document.getElementById('packDesc')?.value.trim();
    const statusEl = document.getElementById('packAutoTrStatus');
    if (!title || !desc) {
      alert('Renseignez d\'abord le titre et la description du pack.');
      return;
    }

    if (statusEl) statusEl.textContent = 'Traduction en cours (EN, ES, DE)...';
    const langs = ['en', 'es', 'de'];
    const translations = { fr: { title, desc } };

    await Promise.all(langs.map(async (l) => {
      const [trTitle, trDesc] = await Promise.all([
        translateText(title, l, 'fr'),
        translateText(desc, l, 'fr')
      ]);
      translations[l] = { title: trTitle, desc: trDesc };
    }));

    window._pendingPackTranslations = translations;
    if (statusEl) {
      statusEl.textContent = '✅ Traduit automatiquement en Anglais, Espagnol et Allemand !';
      statusEl.style.color = '#10b981';
    }
  };

  window.getLocalizedPackText = function (pack) {
    const lang = getCurrentLang();
    if (pack.translations && pack.translations[lang]) {
      return {
        title: pack.translations[lang].title || pack.title,
        desc: pack.translations[lang].desc || pack.desc
      };
    }

    // Traduction à la volée pour les packs sans traduction pré-enregistrée
    if (lang !== 'fr' && pack.id && !window._liveTrInFlight?.[pack.id + '_' + lang]) {
      window._liveTrInFlight = window._liveTrInFlight || {};
      window._liveTrInFlight[pack.id + '_' + lang] = true;
      Promise.all([
        translateText(pack.title, lang, 'fr'),
        translateText(pack.desc, lang, 'fr')
      ]).then(([trTitle, trDesc]) => {
        pack.translations = pack.translations || {};
        pack.translations[lang] = { title: trTitle, desc: trDesc };
        document.querySelectorAll(`[data-pack-title="${pack.id}"]`).forEach(el => {
          el.textContent = trTitle;
        });
        document.querySelectorAll(`[data-pack-desc="${pack.id}"]`).forEach(el => {
          el.textContent = trDesc;
        });
      });
    }

    return { title: pack.title, desc: pack.desc };
  };

  window.addEventListener('DOMContentLoaded', applyStaticTranslations);
})();
