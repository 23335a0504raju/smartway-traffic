"""Turning a count over a short time into an hourly rate, with how far to trust it."""


def hourly_estimate(count, seconds):
    """Arrivals per hour, with a 95% range that treats arrivals as random (Poisson).
    The range is only about chance: it cannot tell whether the minutes filmed were
    typical of the hour."""
    per_hour = 3600 / seconds
    low = 0.0 if count == 0 else count * (1 - 1 / (9 * count) - 1.96 / (3 * count ** 0.5)) ** 3
    high = (count + 1) * (1 - 1 / (9 * (count + 1)) + 1.96 / (3 * (count + 1) ** 0.5)) ** 3
    return {
        "per_hour": round(count * per_hour),
        "low": round(low * per_hour),
        "high": round(high * per_hour),
    }


def quality(count, seconds):
    if seconds >= 120 and count >= 30:
        return "good"
    if seconds >= 45 and count >= 10:
        return "fair"
    return "low"
