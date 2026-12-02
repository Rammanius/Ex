(function () {
    var DATA_URL = "data/registries.json";
    var dataPromise = null;

    var COLUMNS = {
        "certification-bodies": ["regNumber", "status", "name", "direction", "contacts"],
        "labs": ["regNumber", "status", "name", "scope", "contacts"],
        "training-centers": ["regNumber", "status", "name", "scope", "validUntil", "contacts"],
        "product-certificates": ["certNumber", "status", "applicant", "manufacturer", "product", "issueDate", "expiryDate"],
        "qms-certificates": ["certNumber", "status", "organization", "scope", "issueDate", "expiryDate"],
        "service-certificates": ["certNumber", "status", "organization", "services", "issueDate", "expiryDate"]
    };

    function normalize(value) {
        return (value || "").toString().trim().toLowerCase().replace(/ё/g, "е");
    }

    function getFilterValue(row, key) {
        return normalize(row.getAttribute("data-" + key));
    }

    function matchesFilter(row, key, value) {
        if (!value) return true;
        var attrValue = getFilterValue(row, key);
        if (attrValue) {
            if (attrValue === value) return true;
            return attrValue.split(/[,;]+/).some(function (part) {
                return part.trim() === value;
            });
        }
        return normalize(row.textContent).indexOf(value) !== -1;
    }

    function loadData() {
        if (!dataPromise) {
            dataPromise = fetch(DATA_URL, { cache: "no-cache" }).then(function (response) {
                if (!response.ok) throw new Error("HTTP " + response.status);
                return response.json();
            });
        }
        return dataPromise;
    }

    function buildRow(item, columns) {
        var tr = document.createElement("tr");
        if (item.status) tr.setAttribute("data-status", normalize(item.status));
        if (item.direction) tr.setAttribute("data-direction", normalize(item.direction));

        columns.forEach(function (col) {
            var td = document.createElement("td");
            td.textContent = item[col] != null ? String(item[col]) : "";
            tr.appendChild(td);
        });
        return tr;
    }

    function initRegistry(registry) {
        var search = registry.querySelector("[data-registry-search]");
        var filters = Array.prototype.slice.call(registry.querySelectorAll("[data-registry-filter]"));
        var reset = registry.querySelector("[data-registry-reset]");
        var tbody = registry.querySelector("[data-registry-body]");
        var emptyRow = registry.querySelector("[data-registry-empty]");

        if (!tbody) return;

        var registryKey = (registry.getAttribute("data-registry") || "").trim();
        var columns = COLUMNS[registryKey];
        var loadFailed = false;

        function getRows() {
            return Array.prototype.slice.call(tbody.querySelectorAll("tr")).filter(function (row) {
                return !row.hasAttribute("data-registry-empty");
            });
        }

        function applyFilters() {
            var rows = getRows();
            var query = normalize(search ? search.value : "");
            var activeFilters = filters.map(function (filter) {
                return {
                    key: filter.getAttribute("data-registry-filter"),
                    value: normalize(filter.value)
                };
            });
            var visibleCount = 0;

            rows.forEach(function (row) {
                var searchSource = normalize(row.getAttribute("data-search") || row.textContent);
                var isVisible = (!query || searchSource.indexOf(query) !== -1) && activeFilters.every(function (filter) {
                    return matchesFilter(row, filter.key, filter.value);
                });

                row.hidden = !isVisible;
                if (isVisible) visibleCount += 1;
            });

            if (emptyRow) {
                emptyRow.hidden = visibleCount !== 0;
                var emptyCell = emptyRow.querySelector("td");
                if (emptyCell) {
                    if (rows.length === 0) {
                        emptyCell.textContent = loadFailed
                            ? "Не удалось загрузить данные реестра."
                            : "Записи реестра пока не добавлены.";
                    } else {
                        emptyCell.textContent = "По выбранным параметрам записи не найдены.";
                    }
                }
            }
        }

        if (search) {
            var initialQuery = new URLSearchParams(window.location.search).get("q");
            if (initialQuery) search.value = initialQuery;
            search.addEventListener("input", applyFilters);
        }

        filters.forEach(function (filter) {
            filter.addEventListener("change", applyFilters);
        });

        if (reset) {
            reset.addEventListener("click", function () {
                if (search) search.value = "";
                filters.forEach(function (filter) {
                    filter.value = "";
                });
                applyFilters();
            });
        }

        applyFilters();

        if (columns) {
            loadData()
                .then(function (data) {
                    var items = Array.isArray(data && data[registryKey]) ? data[registryKey] : [];
                    if (items.length === 0) return;

                    var fragment = document.createDocumentFragment();
                    items.forEach(function (item) {
                        fragment.appendChild(buildRow(item, columns));
                    });
                    tbody.insertBefore(fragment, emptyRow || null);
                    applyFilters();
                })
                .catch(function () {
                    loadFailed = true;
                    applyFilters();
                });
        }
    }

    document.addEventListener("DOMContentLoaded", function () {
        document.querySelectorAll("[data-registry]").forEach(initRegistry);
    });
})();
