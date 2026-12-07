/**
 * Savings goal wizard + storage (per user, localStorage)
 * Target wealth is derived from start amount × years (simple growth path display).
 */
(function (global) {
  var KEY = "mobipay_goals";

  function all() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "[]");
    } catch (e) {
      return [];
    }
  }
  function saveAll(list) {
    localStorage.setItem(KEY, JSON.stringify(list));
  }

  function forUser(userId) {
    return all()
      .filter(function (g) {
        return g.userId === userId;
      })
      .sort(function (a, b) {
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      });
  }

  /**
   * Suggested investment target from initial + years.
   * Uses a simple annual growth assumption (~12% nominal) so target is ambitious but readable.
   * target ≈ start * (1.12 ^ years) rounded to nearest 100k, minimum start * years * 1.5 style floor.
   */
  function suggestedTarget(startUGX, years) {
    var start = Number(startUGX) || 0;
    var y = Number(years) || 1;
    var rate = 0.12;
    var grown = start * Math.pow(1 + rate, y);
    // Also ensure target is meaningfully above start
    var floor = start * Math.max(y * 0.8, 3);
    var target = Math.max(grown, floor);
    // Round to nearest 100,000
    return Math.round(target / 100000) * 100000;
  }

  function formatUGX(n) {
    return "UGX " + (Number(n) || 0).toLocaleString("en-UG");
  }

  function create(opts) {
    var g = {
      id: "goal_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      userId: opts.userId,
      name: opts.name || "Wealth goal",
      years: Number(opts.years),
      startAmount: Number(opts.startAmount),
      targetAmount: Number(opts.targetAmount),
      currentAmount: 0,
      createdAt: new Date().toISOString()
    };
    var list = all();
    list.push(g);
    saveAll(list);
    return g;
  }

  function remove(id, userId) {
    saveAll(
      all().filter(function (g) {
        return !(g.id === id && g.userId === userId);
      })
    );
  }

  global.MobipayGoals = {
    forUser: forUser,
    create: create,
    remove: remove,
    suggestedTarget: suggestedTarget,
    formatUGX: formatUGX
  };
})(window);
