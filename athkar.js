/* Waqt athkar: morning, evening and after-prayer remembrance.
   Quran passages (q) are loaded from api.alquran.cloud so the text is exact; the rest is written here.
   t: m = morning only, e = evening only, both when absent. */
(function (root) {
  const ONE_GOD_AR = "لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير";
  const ONE_GOD_EN = "None has the right to be worshipped but Allah alone, without partner. His is the dominion and His is the praise, and He is over all things capable.";
  const ONE_GOD_FR = "Nulle divinité sauf Allah, seul, sans associé. À Lui la royauté et la louange, et Il est capable de toute chose.";
  root.MZ_ATHKAR = {
    morning: [
      { q: "2:255", name: "آية الكرسي (البقرة ٢٥٥)", n: 1, en: "Ayat al-Kursi (Al-Baqarah 2:255)", fr: "Ayat al-Kursi (Al-Baqara 2:255)" },
      { q: "112", name: "سورة الإخلاص", n: 3, en: "Surah Al-Ikhlas", fr: "Sourate Al-Ikhlas" },
      { q: "113", name: "سورة الفلق", n: 3, en: "Surah Al-Falaq", fr: "Sourate Al-Falaq" },
      { q: "114", name: "سورة الناس", n: 3, en: "Surah An-Nas", fr: "Sourate An-Nas" },
      { n: 1, ar: "أصبحنا وأصبح الملك لله، والحمد لله، " + ONE_GOD_AR,
        en: "We have entered the morning and the dominion belongs to Allah, and praise is for Allah. " + ONE_GOD_EN,
        fr: "Nous voici au matin et la royauté appartient à Allah, et louange à Allah. " + ONE_GOD_FR },
      { n: 1, ar: "اللهم بك أصبحنا، وبك أمسينا، وبك نحيا، وبك نموت، وإليك النشور",
        en: "O Allah, by You we enter the morning and by You we enter the evening, by You we live and by You we die, and to You is the resurrection.",
        fr: "Ô Allah, par Toi nous atteignons le matin et le soir, par Toi nous vivons et mourons, et vers Toi est la résurrection." },
      { id: "sayyid", n: 1, ar: "اللهم أنت ربي لا إله إلا أنت، خلقتني وأنا عبدك، وأنا على عهدك ووعدك ما استطعت، أعوذ بك من شر ما صنعت، أبوء لك بنعمتك علي، وأبوء بذنبي فاغفر لي، فإنه لا يغفر الذنوب إلا أنت",
        en: "O Allah, You are my Lord, none has the right to be worshipped but You. You created me and I am Your servant, and I keep Your covenant and promise as best I can. I seek refuge in You from the evil of what I have done. I acknowledge Your favour upon me and I acknowledge my sin, so forgive me, for none forgives sins but You.",
        fr: "Ô Allah, Tu es mon Seigneur, nulle divinité sauf Toi. Tu m'as créé et je suis Ton serviteur, je respecte Ton pacte et Ta promesse autant que je peux. Je cherche refuge auprès de Toi contre le mal que j'ai commis. Je reconnais Tes bienfaits envers moi et je reconnais mon péché ; pardonne-moi, car nul ne pardonne les péchés sauf Toi." },
      { id: "bismillah", n: 3, ar: "بسم الله الذي لا يضر مع اسمه شيء في الأرض ولا في السماء وهو السميع العليم",
        en: "In the name of Allah, with whose name nothing on earth or in the heavens can cause harm, and He is the All-Hearing, the All-Knowing.",
        fr: "Au nom d'Allah, avec le nom duquel rien sur terre ni dans le ciel ne peut nuire, et Il est l'Audient, l'Omniscient." },
      { id: "radi", n: 3, ar: "رضيت بالله ربا، وبالإسلام دينا، وبمحمد صلى الله عليه وسلم نبيا",
        en: "I am pleased with Allah as my Lord, with Islam as my religion and with Muhammad ﷺ as my Prophet.",
        fr: "Je suis satisfait d'Allah comme Seigneur, de l'islam comme religion et de Muhammad ﷺ comme Prophète." },
      { id: "hasbi", n: 7, ar: "حسبي الله لا إله إلا هو، عليه توكلت وهو رب العرش العظيم",
        en: "Allah is sufficient for me, none has the right to be worshipped but Him. In Him I put my trust, and He is the Lord of the Mighty Throne.",
        fr: "Allah me suffit, nulle divinité sauf Lui. En Lui je place ma confiance, et Il est le Seigneur du Trône immense." },
      { id: "afini", n: 3, ar: "اللهم عافني في بدني، اللهم عافني في سمعي، اللهم عافني في بصري، لا إله إلا أنت",
        en: "O Allah, grant me well-being in my body, in my hearing and in my sight. None has the right to be worshipped but You.",
        fr: "Ô Allah, accorde-moi la santé dans mon corps, mon ouïe et ma vue. Nulle divinité sauf Toi." },
      { id: "hayy", n: 1, ar: "يا حي يا قيوم برحمتك أستغيث، أصلح لي شأني كله، ولا تكلني إلى نفسي طرفة عين",
        en: "O Ever-Living, O Sustainer of all, by Your mercy I seek help: set right all my affairs and do not leave me to myself for the blink of an eye.",
        fr: "Ô Vivant, ô Celui qui subsiste par Lui-même, par Ta miséricorde je demande secours : arrange toutes mes affaires et ne m'abandonne pas à moi-même, ne serait-ce qu'un clin d'œil." },
      { id: "subhan", n: 100, ar: "سبحان الله وبحمده", en: "Glory be to Allah and praise be to Him.", fr: "Gloire et louange à Allah." },
      { id: "tahlil", n: 10, ar: ONE_GOD_AR, en: ONE_GOD_EN, fr: ONE_GOD_FR },
      { id: "istighfar", n: 100, ar: "أستغفر الله وأتوب إليه", en: "I seek Allah's forgiveness and turn to Him in repentance.", fr: "Je demande pardon à Allah et je me repens à Lui." },
      { id: "salawat", n: 10, ar: "اللهم صل وسلم على نبينا محمد", en: "O Allah, send prayers and peace upon our Prophet Muhammad.", fr: "Ô Allah, prie sur notre Prophète Muhammad et accorde-lui la paix." },
    ],
    evening: [
      { q: "2:255", name: "آية الكرسي (البقرة ٢٥٥)", n: 1, en: "Ayat al-Kursi (Al-Baqarah 2:255)", fr: "Ayat al-Kursi (Al-Baqara 2:255)" },
      { q: "112", name: "سورة الإخلاص", n: 3, en: "Surah Al-Ikhlas", fr: "Sourate Al-Ikhlas" },
      { q: "113", name: "سورة الفلق", n: 3, en: "Surah Al-Falaq", fr: "Sourate Al-Falaq" },
      { q: "114", name: "سورة الناس", n: 3, en: "Surah An-Nas", fr: "Sourate An-Nas" },
      { n: 1, ar: "أمسينا وأمسى الملك لله، والحمد لله، " + ONE_GOD_AR,
        en: "We have entered the evening and the dominion belongs to Allah, and praise is for Allah. " + ONE_GOD_EN,
        fr: "Nous voici au soir et la royauté appartient à Allah, et louange à Allah. " + ONE_GOD_FR },
      { n: 1, ar: "اللهم بك أمسينا، وبك أصبحنا، وبك نحيا، وبك نموت، وإليك المصير",
        en: "O Allah, by You we enter the evening and by You we enter the morning, by You we live and by You we die, and to You is the return.",
        fr: "Ô Allah, par Toi nous atteignons le soir et le matin, par Toi nous vivons et mourons, et vers Toi est le retour." },
      { ref: "sayyid" }, { ref: "bismillah" }, { ref: "radi" }, { ref: "hasbi" }, { ref: "afini" }, { ref: "hayy" },
      { id: "kalimat", n: 3, ar: "أعوذ بكلمات الله التامات من شر ما خلق",
        en: "I seek refuge in the perfect words of Allah from the evil of what He has created.",
        fr: "Je cherche refuge auprès des paroles parfaites d'Allah contre le mal de ce qu'Il a créé." },
      { ref: "subhan" }, { ref: "tahlil" }, { ref: "istighfar" }, { ref: "salawat" },
    ],
    prayer: [
      { n: 3, ar: "أستغفر الله", en: "I seek Allah's forgiveness.", fr: "Je demande pardon à Allah." },
      { n: 1, ar: "اللهم أنت السلام ومنك السلام، تباركت يا ذا الجلال والإكرام",
        en: "O Allah, You are Peace and from You comes peace. Blessed are You, O Owner of majesty and honour.",
        fr: "Ô Allah, Tu es la Paix et de Toi vient la paix. Béni sois-Tu, ô Plein de majesté et de générosité." },
      { n: 33, ar: "سبحان الله", en: "Glory be to Allah.", fr: "Gloire à Allah." },
      { n: 33, ar: "الحمد لله", en: "Praise be to Allah.", fr: "Louange à Allah." },
      { n: 33, ar: "الله أكبر", en: "Allah is the Greatest.", fr: "Allah est le plus grand." },
      { n: 1, ar: ONE_GOD_AR, en: ONE_GOD_EN, fr: ONE_GOD_FR },
      { q: "2:255", name: "آية الكرسي (البقرة ٢٥٥)", n: 1, en: "Ayat al-Kursi (Al-Baqarah 2:255)", fr: "Ayat al-Kursi (Al-Baqara 2:255)" },
    ],
  };
  // Resolve { ref } entries to the morning item with that id.
  const byId = Object.fromEntries(root.MZ_ATHKAR.morning.filter(x => x.id).map(x => [x.id, x]));
  root.MZ_ATHKAR.evening = root.MZ_ATHKAR.evening.map(x => (x.ref ? byId[x.ref] : x));
})(typeof self !== "undefined" ? self : this);
