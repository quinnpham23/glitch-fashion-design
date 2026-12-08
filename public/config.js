/*
 * GLITCH — Order for Print: settings.
 *
 * The Fashion Design sliders are built into this page. Their images are the ORIGINAL files, loaded
 * unchanged from the existing slider websites (nothing is copied, cropped or re-encoded). The three
 * standalone slider websites stay online as they were, saving to their own tables.
 *
 * Print decisions are saved to Supabase tables print_selections and print_selection_ratings, and final reflections to print_reflections.
 * The publishable key below is PUBLIC by design: the database only lets visitors ADD rows to those
 * tables. They cannot read, change or delete anything. Never put a "secret" key in this file.
 */
window.GLITCH_CONFIG = {
  issue: 'ISSUE 003 / ONLINE',

  supabase: {
    url: 'https://sqnbputenymoqnmoneeo.supabase.co',
    publishableKey: 'sb_publishable_DC_pqbSYy_aOFfYGvi4Xlw_ypt0mAXf',
    selectionsTable: 'print_selections',
    ratingsTable: 'print_selection_ratings',
    reflectionsTable: 'print_reflections',
  },

  /*
   * Saved with every row. Only the published address saves as the real study (studyVersion below);
   * this computer (localhost) and Vercel preview links save as "glitch-print-test", so test rows are
   * easy to tell apart (and to remove).
   */
  liveHostnames: ['glitch-order-for-print.vercel.app'],
  // v1 = 8–9 Dec 2026 (print selection only). v2 = with the Fashion Design introduction and final reflection.
  studyVersion: 'glitch-print-v2',
  testStudyVersion: 'glitch-print-test',

  /* The same three optional questions for every fashion artwork (1 = very low, 5 = very high). */
  ratingQuestions: [
    { id: 'creativity', label: 'Creativity', question: 'How creative do you find this design?' },
    { id: 'authenticity', label: 'Authenticity', question: 'How authentic does this design feel to you?' },
    { id: 'visual_appeal', label: 'Visual appeal', question: 'How visually appealing do you find this design?' },
  ],

  fashion: [
    {
      id: 'artwork-1',
      dbId: 'fashion-artwork-1',
      number: '01',
      title: 'Artwork 01',
      meta: 'Environment · Garment · Hairstyle',
      kind: 'turntable', // three independent columns, each with five levels and an 8-view turntable
      imageBase: 'https://perception-paradox-exhibition.vercel.app/images',
      // Original image size in pixels: the frames take this shape and the images are never cropped.
      width: 1080,
      height: 1920,
      angles: 8,
      categories: [
        { id: 'environment', label: 'Environment' },
        { id: 'garment', label: 'Garment Design' },
        { id: 'hairstyle', label: 'Hairstyle' },
      ],
      // The exhibition's own level names (not percentages of authorship).
      levelLabels: [
        'Original (Human-created)',
        'AI-assisted Variation 1',
        'AI-assisted Variation 2',
        'AI-assisted Variation 3',
        'AI-assisted Variation 4',
      ],
      cover: 'garment/level-0/angle-01.png',
    },
    {
      id: 'artwork-2',
      dbId: 'fashion-artwork-2',
      number: '02',
      title: 'Artwork 02',
      meta: 'Print · Hairstyle · Accessories',
      kind: 'combination', // three controls, 27 combinations (public/fashion-data.js)
      imageBase: 'https://perception-paradox-artwork-2.vercel.app/images',
      width: 1080,
      height: 1920,
    },
    {
      id: 'artwork-3',
      dbId: 'fashion-artwork-3',
      number: '03',
      title: 'Artwork 03',
      meta: 'Top · Skirt · Shoes',
      kind: 'combination',
      imageBase: 'https://perception-paradox-artwork-3.vercel.app/images',
      width: 1080,
      height: 1920,
    },
  ],

  /*
   * PHOTOGRAPHY — reserved for Ney's existing artwork slider website. Leave empty until it is ready.
   * An entry needs: id, number, title, meta, url (her live slider), cover: { src, width, height }.
   * It appears as a card that opens her slider inside the page, unchanged.
   */
  photography: [],
};
