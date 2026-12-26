-- BritBox, Acorn TV, AMC+, Shudder, Crunchyroll, hayu, MUBI and Kanopy aren't on the site.
DELETE FROM offers WHERE service IN ('britbox', 'acorntv', 'amc', 'shudder', 'crunchyroll', 'hayu', 'mubi', 'kanopy');
DELETE FROM arrivals WHERE service IN ('britbox', 'acorntv', 'amc', 'shudder', 'crunchyroll', 'hayu', 'mubi', 'kanopy');
