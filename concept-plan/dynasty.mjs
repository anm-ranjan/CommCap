// Support a child starts with after a parent leaves office. First proposal, made-up numbers. Run: node dynasty.mjs
// openness = average of education and press freedom (0..1); trained = share of the name effect removed by a real career of their own
export const start = (parentSupport, openness, trained = 0) =>
  Math.round(50 + 0.5 * (parentSupport - 50) + 12 * (1 - 2 * openness) * (openness > 0.5 ? 1 - trained : 1));
for (const [name, o] of [['closed, little schooling', 0.2], ['open, educated', 0.9]])
  for (const p of [70, 30]) console.log(name, '| parent left at', p, '| child starts at', start(p, o), '| after own career', start(p, o, 0.75));
