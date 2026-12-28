package app.loopi;

import java.time.*;
import java.util.Random;

/** One draw per local reset cycle. An active deadline is absolute. */
final class Budget {
    static int draw(Random random) { return 1 + random.nextInt(10); }

    static long next(long now, int minutes, ZoneId zone) {
        ZonedDateTime local = Instant.ofEpochMilli(now).atZone(zone);
        LocalDate date = local.toLocalDate();
        LocalTime time = LocalTime.of(minutes / 60, minutes % 60);
        ZonedDateTime candidate = date.atTime(time).atZone(zone);
        if (!candidate.isAfter(local)) candidate = date.plusDays(1).atTime(time).atZone(zone);
        return candidate.toInstant().toEpochMilli();
    }

    static boolean locked(int total, int limit, int bonus) { return total >= limit + bonus; }

    static int mood(int total, int limit, int bonus, int passes) {
        if (locked(total, limit, bonus)) return 9;
        if (passes >= 3) return 11;
        if (passes == 2) return 10;
        return Math.min(8, total * 9 / limit);
    }
}
