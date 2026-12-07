(() => {
  const canvas = document.getElementById("budgetDonut");
  if (!canvas || !window.BUDGET_DATA || typeof Chart === "undefined") return;

  const monthFilter = document.getElementById("monthFilter");
  const yearFilter = document.getElementById("yearFilter");
  const viewButtons = [...document.querySelectorAll(".filter-toggle-btn")];
  const periodLabel = document.getElementById("chartPeriodLabel");

  const kr = new Intl.NumberFormat("nb-NO", {
    style: "currency",
    currency: "NOK",
    maximumFractionDigits: 0
  });

  const parentColors = {
    FIXED: "#5d8de6",
    SAVINGS: "#79bf67",
    ESSENTIALS: "#f5c35a",
    DISCRETIONARY: "#f28b55",
    OTHER: "#9a9a9a"
  };

  const outerPalette = {
    FIXED: ["#5d8de6","#6e9bea","#7ba5ed","#88afef","#95b8f1","#a2c1f3","#afcaf5","#bcd3f7","#c9dcf9","#d6e5fb"],
    SAVINGS: ["#79bf67","#88c777","#97cf87","#a6d797","#b5dfa7","#c4e7b7"],
    ESSENTIALS: ["#f5c35a","#f7cb72","#f8d38a","#f9dba2","#fbe3ba"],
    DISCRETIONARY: ["#f28b55","#f49a69","#f6a97d","#f8b891","#fac7a5","#fbd6b9"],
    OTHER: ["#999999","#aaaaaa","#bbbbbb","#cccccc"]
  };

  let chart;
  let incomeExpenseChart;
  let currentView = "month";

  const years = Object.keys(window.BUDGET_DATA)
    .sort((a, b) => Number(b) - Number(a));

  years.forEach(year => yearFilter.add(new Option(year, year)));

  function populateMonths() {
    monthFilter.innerHTML = "";

    const months = Object.keys(
      window.BUDGET_DATA[yearFilter.value] || {}
    );

    months.forEach(month =>
      monthFilter.add(new Option(month, month))
    );

    const currentMonth = new Date().toLocaleString("en-US", {
      month: "short"
    });

    if (months.includes(currentMonth)) {
      monthFilter.value = currentMonth;
    } else if (months.length) {
      monthFilter.value = months[0];
    }
  }  

  const currentYear = String(new Date().getFullYear());

  yearFilter.value = years.includes(currentYear)
    ? currentYear
    : years[0];

  populateMonths();

  function aggregateForYear(year) {
    const months = Object.values(window.BUDGET_DATA[year] || {});
    const categoryMap = new Map();
    let income = 0;

    months.forEach(month => {
      income += Number(month.income || 0);

      (month.categories || []).forEach(item => {
        const key = `${item.parent}__${item.name}`;
        const existing = categoryMap.get(key) || {
          parent: item.parent,
          name: item.name,
          amount: 0
        };
        existing.amount += Number(item.amount || 0);
        categoryMap.set(key, existing);
      });
    });

    // Keep sub-categories contiguous per parent so the outer ring lines up
    // with the inner ring, even when a category first appears in a later month.
    const parentOrder = [];
    categoryMap.forEach(item => {
      if (!parentOrder.includes(item.parent)) parentOrder.push(item.parent);
    });

    const categories = [...categoryMap.values()].sort(
      (a, b) => parentOrder.indexOf(a.parent) - parentOrder.indexOf(b.parent)
    );

    return {
      income,
      categories
    };
  }

  function selectedData() {
    const year = yearFilter.value;
    if (currentView === "year") return aggregateForYear(year);

    return window.BUDGET_DATA[year]?.[monthFilter.value] || {
      income: 0,
      categories: []
    };
  }

  function buildParentData(categories) {
    const totals = new Map();

    categories.forEach(item => {
      const amount = Number(item?.amount);
      if (Number.isFinite(amount) && amount > 0) {
        totals.set(
          item.parent,
          (totals.get(item.parent) || 0) + amount
        );
      }
    });

    return [...totals.entries()].map(([name, amount]) => ({ name, amount }));
  }

  function pct(amount, total) {
    return total ? (Number(amount) / total) * 100 : 0;
  }

  const centerTotalPlugin = {
  id: "centerTotal",

  afterDatasetsDraw(chart) {
    const { ctx } = chart;

    const total = chart.$budgetTotal || 0;
    const formatter = chart.$currencyFormatter;

    // Inner category dataset
    const meta = chart.getDatasetMeta(0);

    if (!meta?.data?.length) {
      return;
    }

    // Get exact center of donut
    const firstArc = meta.data[0];

    const centerX = firstArc.x;
    const centerY = firstArc.y;

    const compact = chart.width < 700;

    const titleSize = compact ? 10 : 13;
    const amountSize = compact ? 22 : 34;

    ctx.save();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const fontFamily = '"Inter", "Segoe UI", Arial, sans-serif';

    ctx.fillStyle = "#4f46e5";
    ctx.font = `800 ${titleSize}px ${fontFamily}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = compact ? "1.5px" : "2.5px";

    ctx.fillText(
      "TOTAL EXPENSE",
      centerX,
      centerY - (compact ? 20 : 26)
    );

    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

    ctx.font = `800 ${amountSize}px ${fontFamily}`;

    const amountText = formatter(total);
    const amountWidth = ctx.measureText(amountText).width;
    const amountGradient = ctx.createLinearGradient(
      centerX - amountWidth / 2, 0,
      centerX + amountWidth / 2, 0
    );
    amountGradient.addColorStop(0, "#1e1b4b");
    amountGradient.addColorStop(0.5, "#4338ca");
    amountGradient.addColorStop(1, "#7c3aed");

    ctx.save();
    ctx.shadowColor = "rgba(67, 56, 202, 0.25)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = amountGradient;
    ctx.fillText(amountText, centerX, centerY + 6);
    ctx.restore();

    const income = chart.$incomeTotal || 0;
    if (income > 0) {
      const surplus = income >= total;
      const incomeSize = compact ? 13 : 17;
      const incomeText = `INCOME ${formatter(income)}`;

      ctx.font = `700 ${incomeSize}px ${fontFamily}`;
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0.5px";

      const padX = compact ? 10 : 14;
      const pillW = ctx.measureText(incomeText).width + padX * 2;
      const pillH = incomeSize + (compact ? 10 : 14);
      const pillY = centerY + (compact ? 26 : 34);

      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(centerX - pillW / 2, pillY, pillW, pillH, pillH / 2);
      } else {
        ctx.rect(centerX - pillW / 2, pillY, pillW, pillH);
      }
      ctx.fillStyle = surplus ? "rgba(46, 125, 50, 0.12)" : "rgba(198, 40, 40, 0.12)";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = surplus ? "rgba(46, 125, 50, 0.55)" : "rgba(198, 40, 40, 0.55)";
      ctx.stroke();

      ctx.fillStyle = surplus ? "#1b5e20" : "#b71c1c";
      ctx.fillText(incomeText, centerX, pillY + pillH / 2 + 1);
    }

    ctx.restore();
  }
};

  // Soft halo behind the donut: green when income covers expenses, red otherwise.
  const incomeBackgroundPlugin = {
    id: "incomeBackground",

    beforeDatasetsDraw(chart) {
      const income = chart.$incomeTotal || 0;
      const expense = chart.$expenseTotal || 0;
      const meta = chart.getDatasetMeta(1);

      if (income <= 0 || !meta?.data?.length) return;

      const { x, y, outerRadius } = meta.data[0].getProps(
        ["x", "y", "outerRadius"],
        true
      );

      const surplus = income >= expense;
      const rgb = surplus ? "76, 175, 80" : "229, 57, 53";
      const haloRadius = outerRadius + (chart.width < 700 ? 10 : 16);

      const { ctx } = chart;
      ctx.save();

      const gradient = ctx.createRadialGradient(x, y, 0, x, y, haloRadius);
      gradient.addColorStop(0, `rgba(${rgb}, 0.10)`);
      gradient.addColorStop(0.85, `rgba(${rgb}, 0.22)`);
      gradient.addColorStop(1, `rgba(${rgb}, 0.32)`);

      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(${rgb}, 0.6)`;
      ctx.stroke();

      ctx.restore();
    }
  };

  const innerRingLabelsPlugin = {
    id: "innerRingLabels",

    afterDatasetsDraw(chart) {
      const parentsForLabels = chart.$parentCategoryData || [];
      const formatter = chart.$currencyFormatter;
      const meta = chart.getDatasetMeta(0);
      const values = chart.data.datasets[0]?.data || [];
      const total = values.reduce((sum, value) => sum + Number(value || 0), 0);

      if (!parentsForLabels.length || !meta?.data?.length) return;

      const { ctx } = chart;
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      meta.data.forEach((arc, index) => {
        const value = Number(values[index] || 0);
        const percentage = total ? (value / total) * 100 : 0;

        if (percentage < 7) return;

        const props = arc.getProps(
          ["x","y","startAngle","endAngle","innerRadius","outerRadius"],
          true
        );

        const angle = (props.startAngle + props.endAngle) / 2;
        const radius =
          props.innerRadius +
          (props.outerRadius - props.innerRadius) * 0.52;

        const x = props.x + Math.cos(angle) * radius;
        const y = props.y + Math.sin(angle) * radius;
        const item = parentsForLabels[index];

        if (!item) return;

        const compact = chart.width < 700;
        const titleSize = compact ? 11 : 14;
        const amountSize = compact ? 10 : 12;
        const percentageSize = compact ? 10 : 11;

        ctx.fillStyle = "#151515";

        ctx.font = `700 ${titleSize}px "Inter", Arial, sans-serif`;
        ctx.fillText(item.name, x, y - 18);

        ctx.font = `600 ${amountSize}px "Inter", Arial, sans-serif`;
        ctx.fillText(formatter(item.amount), x, y);

        ctx.font = `500 ${percentageSize}px "Inter", Arial, sans-serif`;
        ctx.fillText(`${percentage.toFixed(0)}%`, x, y + 17);
      });

      ctx.restore();
    }
  };


  const outerRingCalloutsPlugin = {
    id: "outerRingCallouts",

    afterDatasetsDraw(chart) {
      const categories = chart.$subCategoryData || [];
      const formatter = chart.$currencyFormatter;
      const expenseTotal = chart.$expenseTotal || 0;

      if (!categories.length) return;

      const meta = chart.getDatasetMeta(1);
      if (!meta?.data?.length) return;

      const { ctx, chartArea } = chart;
      const centerX = (chartArea.left + chartArea.right) / 2;

      const parentColorMap = chart.$parentColors || {};
      const fontFamily = '"Inter", Arial, sans-serif';

      const leftLabels = [];
      const rightLabels = [];

      meta.data.forEach((arc, index) => {
        const item = categories[index];
        if (!item) return;

        const props = arc.getProps(
          ["x", "y", "startAngle", "endAngle", "outerRadius"],
          true
        );

        const angle = (props.startAngle + props.endAngle) / 2;
        const edgeX = props.x + Math.cos(angle) * props.outerRadius;
        const edgeY = props.y + Math.sin(angle) * props.outerRadius;

        const side = edgeX >= centerX ? "right" : "left";

        const label = {
          index,
          item,
          angle,
          edgeX,
          edgeY,
          side,
          y: edgeY
        };

        (side === "right" ? rightLabels : leftLabels).push(label);
      });

      function resolveOverlaps(labels, minGap, minY, maxY) {
        labels.sort((a, b) => a.y - b.y);

        for (let i = 1; i < labels.length; i++) {
          if (labels[i].y - labels[i - 1].y < minGap) {
            labels[i].y = labels[i - 1].y + minGap;
          }
        }

        if (labels.length && labels[labels.length - 1].y > maxY) {
          const overflow = labels[labels.length - 1].y - maxY;
          for (const label of labels) label.y -= overflow;
        }

        if (labels.length && labels[0].y < minY) {
          const underflow = minY - labels[0].y;
          for (const label of labels) label.y += underflow;
        }
      }

      const minY = chartArea.top + 18;
      const maxY = chartArea.bottom - 18;
      const minGap = chart.width < 800 ? 27 : 32;

      resolveOverlaps(leftLabels, minGap, minY, maxY);
      resolveOverlaps(rightLabels, minGap, minY, maxY);

      ctx.save();
      ctx.lineWidth = 1.4;
      ctx.textBaseline = "middle";

      const isCompact = chart.width < 800;
      const nameSize = isCompact ? 10 : 12;
      const detailSize = isCompact ? 9 : 11;
      const elbow = isCompact ? 22 : 34;
      const textGap = isCompact ? 8 : 10;

      [...leftLabels, ...rightLabels].forEach(label => {
        const { item, side, edgeX, edgeY, y } = label;
        const color = parentColorMap[item.parent] || "#666666";
        const dir = side === "right" ? 1 : -1;

        const lineStartX = edgeX;
        const lineStartY = edgeY;

        const elbowX = lineStartX + dir * elbow;
        const textX = elbowX + dir * (isCompact ? 70 : 105);
        const lineEndX = textX - dir * textGap;

        ctx.strokeStyle = color;
        ctx.fillStyle = color;

        // leader line
        ctx.beginPath();
        ctx.moveTo(lineStartX, lineStartY);
        ctx.lineTo(elbowX, y);
        ctx.lineTo(lineEndX, y);
        ctx.stroke();

        // small dot where line starts
        ctx.beginPath();
        ctx.arc(lineStartX, lineStartY, 2.2, 0, Math.PI * 2);
        ctx.fill();

        // arrow head pointing toward the donut
        const arrowBaseX = lineStartX + dir * 7;
        ctx.beginPath();
        ctx.moveTo(lineStartX, lineStartY);
        ctx.lineTo(arrowBaseX, lineStartY - 4);
        ctx.lineTo(arrowBaseX, lineStartY + 4);
        ctx.closePath();
        ctx.fill();

        ctx.textAlign = side === "right" ? "left" : "right";

        ctx.font = `700 ${nameSize}px ${fontFamily}`;
        ctx.fillText(item.name, textX, y - 8);

        const percentage = expenseTotal
          ? (Number(item.amount || 0) / expenseTotal) * 100
          : 0;

        ctx.fillStyle = "#3f4650";
        ctx.font = `500 ${detailSize}px ${fontFamily}`;
        ctx.fillText(
          `${formatter(item.amount)} (${percentage.toFixed(0)}%)`,
          textX,
          y + 9
        );
      });

      ctx.restore();
    }
  };

  function renderIncomeExpenseTrend() {
    const trendCanvas = document.getElementById("incomeExpenseChart");
    const trendYearFilter = document.getElementById("trendYearFilter");

    if (!trendCanvas || !trendYearFilter) return;

    const year = trendYearFilter.value;

    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    const monthlyIncome = months.map(month => {
      const monthData = window.BUDGET_DATA?.[year]?.[month];

      return Number(monthData?.income || 0);
    });

    const monthlyExpenses = months.map(month => {
      const monthData = window.BUDGET_DATA?.[year]?.[month];

      if (!monthData) return 0;

      return (monthData.categories || []).reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0
      );
    });

    // Running balance (cumulative income − expenses); null for months without data
    let runningBalance = 0;
    const fundsRemaining = months.map((month, index) => {
      const income = monthlyIncome[index];
      const expenses = monthlyExpenses[index];
      if (income === 0 && expenses === 0) return null;
      runningBalance += income - expenses;
      return runningBalance;
    });

    const surplusMonthNames = [];
    const deficitMonthNames = [];

    let totalIncome = 0;
    let totalExpenses = 0;

    months.forEach((month, index) => {
      const income = monthlyIncome[index];
      const expenses = monthlyExpenses[index];

      totalIncome += income;
      totalExpenses += expenses;

      // Ignore months where no data exists yet
      if (income === 0 && expenses === 0) {
        return;
      }

      if (income > expenses) {
        surplusMonthNames.push(month);
      } else if (expenses > income) {
        deficitMonthNames.push(month);
      }
    });

    const net = totalIncome - totalExpenses;

    const surplusMonthsElement =
      document.getElementById("surplusMonths");

    const deficitMonthsElement =
      document.getElementById("deficitMonths");

    const surplusMonthNamesElement =
      document.getElementById("surplusMonthNames");

    const deficitMonthNamesElement =
      document.getElementById("deficitMonthNames");

    const yearIncomeTotalElement =
      document.getElementById("yearIncomeTotal");

    const yearExpenseTotalElement =
      document.getElementById("yearExpenseTotal");

    const yearNetTotalElement =
      document.getElementById("yearNetTotal");

    const trendYearTotalElement =
      document.getElementById("trendYearTotal");


    if (surplusMonthsElement) {
      surplusMonthsElement.textContent =
        `${surplusMonthNames.length} ${
          surplusMonthNames.length === 1 ? "month" : "months"
        } with surplus`;
    }

    if (deficitMonthsElement) {
      deficitMonthsElement.textContent =
        `${deficitMonthNames.length} ${
          deficitMonthNames.length === 1 ? "month" : "months"
        } with deficit`;
    }

    if (surplusMonthNamesElement) {
      surplusMonthNamesElement.textContent =
        surplusMonthNames.length
          ? surplusMonthNames.join(", ")
          : "—";
    }

    if (deficitMonthNamesElement) {
      deficitMonthNamesElement.textContent =
        deficitMonthNames.length
          ? deficitMonthNames.join(", ")
          : "—";
    }

    if (trendYearTotalElement) {
      trendYearTotalElement.textContent = `Total for ${year}`;
    }

    if (yearIncomeTotalElement) {
      yearIncomeTotalElement.textContent =
        kr.format(totalIncome);
    }

    if (yearExpenseTotalElement) {
      yearExpenseTotalElement.textContent =
        kr.format(totalExpenses);
    }

    if (yearNetTotalElement) {
      const netLabel = net >= 0 ? "Surplus" : "Deficit";

      yearNetTotalElement.textContent =
        `${kr.format(Math.abs(net))} (${netLabel})`;

      yearNetTotalElement.classList.toggle(
        "positive",
        net >= 0
      );

      yearNetTotalElement.classList.toggle(
        "negative",
        net < 0
      );
    }

    if (incomeExpenseChart) {
      incomeExpenseChart.destroy();
    }

    const compactKr = new Intl.NumberFormat("nb-NO", {
      notation: "compact",
      maximumFractionDigits: 1
    });

    const netMarkersPlugin = {
      id: "netMarkers",

      afterDatasetsDraw(chart) {
        const incomeMeta = chart.getDatasetMeta(0);
        const expenseMeta = chart.getDatasetMeta(1);
        const showNet = chart.isDatasetVisible(0) && chart.isDatasetVisible(1);

        const { ctx } = chart;
        const compact = chart.width < 700;
        const fontSize = compact ? 9 : 11;

        ctx.save();
        ctx.font = `700 ${fontSize}px "Inter", "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        months.forEach((month, index) => {
          if (!showNet) return;

          const income = monthlyIncome[index];
          const expenses = monthlyExpenses[index];
          if (income === 0 && expenses === 0) return;

          const incomePoint = incomeMeta.data[index];
          const expensePoint = expenseMeta.data[index];
          if (!incomePoint || !expensePoint) return;

          const diff = income - expenses;
          const surplus = diff >= 0;
          const color = surplus ? "#2e7d32" : "#c62828";
          const x = incomePoint.x;
          const topY = Math.min(incomePoint.y, expensePoint.y);
          const bottomY = Math.max(incomePoint.y, expensePoint.y);

          // Dashed connector showing the gap between income and expenses
          ctx.setLineDash([3, 3]);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.moveTo(x, topY);
          ctx.lineTo(x, bottomY);
          ctx.stroke();
          ctx.setLineDash([]);

          const text = `${surplus ? "\u25B2 +" : "\u25BC \u2212"}${compactKr.format(Math.abs(diff))}`;
          const padX = 6;
          const pillW = ctx.measureText(text).width + padX * 2;
          const pillH = fontSize + 8;
          const pillX = Math.min(
            Math.max(x - pillW / 2, chart.chartArea.left),
            chart.chartArea.right - pillW
          );
          const pillY = Math.max(topY - pillH - 10, chart.chartArea.top - pillH);

          ctx.beginPath();
          if (ctx.roundRect) {
            ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
          } else {
            ctx.rect(pillX, pillY, pillW, pillH);
          }
          ctx.fillStyle = surplus ? "#e8f5e9" : "#ffebee";
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = color;
          ctx.stroke();

          ctx.fillStyle = color;
          ctx.fillText(text, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
        });

        const fundsMeta = chart.getDatasetMeta(2);
        if (fundsMeta && chart.isDatasetVisible(2)) {
          ctx.font = `700 ${compact ? 9 : 11}px "Inter", "Segoe UI", Arial, sans-serif`;
          ctx.fillStyle = "#4338ca";

          fundsRemaining.forEach((value, index) => {
            const point = fundsMeta.data[index];
            if (value === null || !point) return;

            const label = compactKr.format(value);
            const labelY = Math.min(point.y + (compact ? 13 : 16), chart.chartArea.bottom - 8);
            const w = ctx.measureText(label).width + 8;
            const h = (compact ? 9 : 11) + 6;

            ctx.beginPath();
            if (ctx.roundRect) {
              ctx.roundRect(point.x - w / 2, labelY - h / 2, w, h, 4);
            } else {
              ctx.rect(point.x - w / 2, labelY - h / 2, w, h);
            }
            ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = "rgba(99, 102, 241, 0.5)";
            ctx.stroke();

            ctx.fillStyle = "#4338ca";
            ctx.fillText(label, point.x, labelY + 0.5);
          });
        }

        ctx.restore();
      }
    };

    incomeExpenseChart = new Chart(trendCanvas, {
      type: "line",
      plugins: [netMarkersPlugin],

      data: {
        labels: months,

        datasets: [
            {
              label: "Income",
              data: monthlyIncome,
              borderColor: "#79bf67",
              backgroundColor: "rgba(121, 191, 103, 0.18)",
              tension: 0.3,
              borderWidth: 3,
              pointRadius: 4,
              pointHoverRadius: 6,
              fill: {
                target: 1,
                above: "rgba(121, 191, 103, 0.18)",
                below: "rgba(242, 139, 85, 0.18)"
              }
            },
            {
              label: "Expenses",
              data: monthlyExpenses,
              borderColor: "#f28b55",
              backgroundColor: "#f28b55",
              tension: 0.3,
              borderWidth: 3,
              pointRadius: 4,
              pointHoverRadius: 6,
              fill: false
            },
            {
              label: "Funds remaining",
              data: fundsRemaining,
              borderColor: "#6366f1",
              backgroundColor: "#6366f1",
              borderDash: [6, 4],
              tension: 0.3,
              borderWidth: 2.5,
              pointRadius: 3,
              pointHoverRadius: 6,
              pointStyle: "rectRot",
              spanGaps: true,
              fill: false
            }
          ]
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        interaction: {
          mode: "index",
          intersect: false
        },

        plugins: {
          legend: {
            display: true,
            position: "top"
          },

          tooltip: {
            callbacks: {
              title(items) {
                return `${items[0].label} ${year}`;
              },

              label(context) {
                return `${context.dataset.label}: ${kr.format(context.raw)}`;
              },

              afterBody(items) {
                const index = items[0].dataIndex;

                const income = monthlyIncome[index];
                const expenses = monthlyExpenses[index];
                const difference = income - expenses;

                if (difference >= 0) {
                  return `\nSurplus: ${kr.format(difference)}`;
                }

                return `\nDeficit: ${kr.format(Math.abs(difference))}`;
              }
            }
          }
        },

        scales: {
          x: {
            grid: {
              display: false
            }
          },

          y: {
            beginAtZero: true,
            grace: "15%",
            ticks: {
              callback(value) {
                return kr.format(value);
              }
            }
          }
        }
      }
    });
  }

  function renderYearlyOverview() {
    const overviewYearFilter =
      document.getElementById("overviewYearFilter");

    if (!overviewYearFilter) return;

    const year = overviewYearFilter.value;
    const yearData = window.BUDGET_DATA?.[year] || {};

    let yearlyIncome = 0;
    let yearlyExpense = 0;

    let annualSave = 0;
    let sanvithII = 0;
    let sanvith = 0;
    let avdrag = 0;

    Object.values(yearData).forEach(monthData => {

      yearlyIncome += Number(monthData.income || 0);

      (monthData.categories || []).forEach(item => {

        const amount = Number(item.amount || 0);

        yearlyExpense += amount;

        const categoryName =
          String(item.name || "")
            .trim()
            .toLowerCase();

        switch (categoryName) {

          case "annualsave":
            annualSave += amount;
            break;

          case "sanvithii":
            sanvithII += amount;
            break;

          case "sanvith":
            sanvith += amount;
            break;

          case "avdrag":
            avdrag += amount;
            break;
        }

      });

    });

    /*
    * Remaining money after every budget category
    */
    const netRemaining =
      yearlyIncome - yearlyExpense;


    /*
    * User-defined Net Savings:
    *
    * annualsave
    * + sanvithII
    * + sanvith
    * + avdrag
    * + remaining income
    */
    const dedicatedSavings =
      annualSave +
      sanvithII +
      sanvith +
      avdrag;

    const netSavings =
      dedicatedSavings + netRemaining;


    /*
    * Savings rate
    */
    const savingsRate =
      yearlyIncome > 0
        ? (netSavings / yearlyIncome) * 100
        : 0;


    /*
    * Update cards
    */

    const incomeElement =
      document.getElementById("overviewIncome");

    const expenseElement =
      document.getElementById("overviewExpense");

    const savingsElement =
      document.getElementById("overviewSavings");

    const savingsRateElement =
      document.getElementById("overviewSavingsRate");


    if (incomeElement) {
      incomeElement.textContent =
        kr.format(yearlyIncome);
    }

    if (expenseElement) {
      expenseElement.textContent =
        kr.format(yearlyExpense);
    }

    if (savingsElement) {
      savingsElement.textContent =
        kr.format(netSavings);
    }

    if (savingsRateElement) {
      savingsRateElement.textContent =
        `${savingsRate.toFixed(1)}%`;
    }


    const incomeYearElement =
      document.getElementById("overviewIncomeYear");

    const expenseYearElement =
      document.getElementById("overviewExpenseYear");

    if (incomeYearElement) {
      incomeYearElement.textContent = year;
    }

    if (expenseYearElement) {
      expenseYearElement.textContent = year;
    }
  }

  function initializeYearlyOverview() {
    const overviewYearFilter =
      document.getElementById("overviewYearFilter");

    if (!overviewYearFilter) return;

    overviewYearFilter.innerHTML = "";

    years.forEach(year => {
      overviewYearFilter.add(
        new Option(year, year)
      );
    });

    const currentYear =
      String(new Date().getFullYear());

    overviewYearFilter.value =
      years.includes(currentYear)
        ? currentYear
        : years[0];

    overviewYearFilter.addEventListener(
      "change",
      renderYearlyOverview
    );

    renderYearlyOverview();
  }

  function initializeTrendChart() {
    const trendYearFilter = document.getElementById("trendYearFilter");

    if (!trendYearFilter) return;

    trendYearFilter.innerHTML = "";

    years.forEach(year => {
      trendYearFilter.add(new Option(year, year));
    });

    const currentYear = String(new Date().getFullYear());

    trendYearFilter.value = years.includes(currentYear)
      ? currentYear
      : years[0];

    trendYearFilter.addEventListener(
      "change",
      renderIncomeExpenseTrend
    );

    renderIncomeExpenseTrend();
  }

  function render() {
    const data = selectedData();
    const categories = (data.categories || []).filter(item => {
      const amount = Number(item?.amount);
      return Number.isFinite(amount) && amount > 0;
    });
    const parents = buildParentData(categories);

    const expenseTotal = categories.reduce(
      (sum, item) => sum + Number(item.amount || 0),
      0
    );

    periodLabel.textContent =
      currentView === "year"
        ? `Yearly view · ${yearFilter.value}`
        : `Monthly view · ${monthFilter.value} ${yearFilter.value}`;

    const parentCounters = {};

    const outerColors = categories.map(item => {
      const parent = item.parent || "OTHER";
      parentCounters[parent] = parentCounters[parent] || 0;

      const palette = outerPalette[parent] || outerPalette.OTHER;
      const color = palette[parentCounters[parent] % palette.length];
      parentCounters[parent]++;

      return color;
    });

    if (chart) chart.destroy();

    chart = new Chart(canvas, {
      type: "doughnut",
      plugins: [incomeBackgroundPlugin, innerRingLabelsPlugin, outerRingCalloutsPlugin, centerTotalPlugin],

      data: {
        labels: categories.map(item => item.name),
        datasets: [
          {
            label: "Categories",
            data: parents.map(item => item.amount),
            backgroundColor: parents.map(
              item => parentColors[item.name] || parentColors.OTHER
            ),
            borderColor: "#ffffff",
            borderWidth: 2,

            radius: "64%",
            cutout: "5%"
          },
          {
            label: "Sub-categories",
            data: categories.map(item => item.amount),
            backgroundColor: outerColors,
            borderColor: "#ffffff",
            borderWidth: 2,

            radius: "85%",
            cutout: "63%"
          }
        ]
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 500 },

        plugins: {
          legend: { display: false },

          tooltip: {
            callbacks: {
              label(context) {
                if (context.datasetIndex === 0) {
                  const item = parents[context.dataIndex];
                  return `${item.name}: ${kr.format(item.amount)} (${pct(item.amount, expenseTotal).toFixed(1)}%)`;
                }

                const item = categories[context.dataIndex];
                return `${item.name}: ${kr.format(item.amount)} (${pct(item.amount, expenseTotal).toFixed(1)}%)`;
              }
            }
          }
        }
      }
    });

    chart.$parentCategoryData = parents;
    chart.$subCategoryData = categories;
    chart.$expenseTotal = expenseTotal;
    chart.$parentColors = parentColors;
    chart.$budgetTotal = expenseTotal;
    chart.$incomeTotal = Number(data.income || 0);
    chart.$currencyFormatter = amount => kr.format(amount);
    chart.update();
  }

  viewButtons.forEach(button => {
    button.addEventListener("click", () => {
      currentView = button.dataset.view;

      viewButtons.forEach(btn => {
        btn.classList.toggle("active", btn === button);
      });

      monthFilter.hidden = currentView === "year";
      render();
    });
  });

  yearFilter.addEventListener("change", () => {
    populateMonths();
    render();
  });

  monthFilter.addEventListener("change", render);

  initializeYearlyOverview();
  initializeTrendChart();
  
  if (document.fonts) {
    document.fonts.ready.then(render);
  } else {
    render();
  }
})();
