"""Sounds that nobody recorded: worked out here, so they are the game's own and may be published.

build.py asks for them by name (library `S` in recipe.json) and cuts them like any recording.
The same name always gives the same samples.
"""

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 32000


def seconds(length_s):
    return np.arange(int(length_s * RATE)) / RATE


def noise(length_s, seed):
    return np.random.default_rng(seed).uniform(-1, 1, int(length_s * RATE))


def through(x, kind, hz, order=2):
    return sosfilt(butter(order, hz, kind, fs=RATE, output="sos"), x)


def decay(t, tau_s, rise_s=0.002):
    return np.minimum(1, t / rise_s) * np.exp(-t / tau_s)


def tone(hz):
    """A sine whose pitch may change on the way."""
    return np.sin(2 * np.pi * np.cumsum(np.broadcast_to(hz, np.shape(hz))) / RATE)


def lay(length_s, *parts):
    out = np.zeros(int(length_s * RATE))
    for at_s, x in parts:
        start = int(at_s * RATE)
        x = x[: len(out) - start]
        out[start : start + len(x)] += x
    return out


def room(x, tail_s, amount, seed):
    """A short street around it: noise that dies away, darker the later it comes."""
    t = seconds(tail_s)
    tail = through(noise(tail_s, seed) * np.exp(-t / (tail_s / 5)), "low", 3800)
    size = len(x) + len(tail)
    wet = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(tail, size), size)
    dry = np.concatenate([x, np.zeros(len(tail))])
    return dry + wet * amount * np.abs(x).max() / max(np.abs(wet).max(), 1e-9)


def thud(hz, tau_s, length_s):
    t = seconds(length_s)
    return tone(hz * (1 + 1.6 * np.exp(-t / 0.018))) * decay(t, tau_s)


def bell(hz, tau_s, length_s, bright=0.4):
    t = seconds(length_s)
    out = np.zeros(len(t))
    for ratio, level, shorter in ((1, 1, 1), (2.0, bright, 0.6), (3.01, bright * 0.5, 0.35)):
        out += np.sin(2 * np.pi * hz * ratio * t) * level * decay(t, tau_s * shorter)
    return out


def stamp():
    """A rubber stamp coming down on a pad of paper on a wooden desk."""
    t = seconds(0.3)
    slap = through(noise(0.3, 1), "band", (700, 5200)) * decay(t, 0.014, 0.0006)
    wood = thud(96, 0.07, 0.3) + 0.5 * thud(212, 0.03, 0.3)
    lift = through(noise(0.12, 2), "band", (1800, 6000)) * decay(seconds(0.12), 0.02, 0.01) * 0.12
    return lay(0.5, (0, slap * 0.9 + wood), (0.17, lift))


def siren():
    """Two slow wails and a yelp, out of a horn on a roof."""
    slow = seconds(4.2)
    rise = 0.5 - 0.5 * np.cos(2 * np.pi * slow / 4.2)
    fast = seconds(3.2)
    yelp = 0.5 - 0.5 * np.cos(2 * np.pi * fast / 0.32)
    pitch = np.concatenate([620 + 830 * rise**0.8, 620 + 830 * rise**0.8, 680 + 800 * yelp])
    # Soft enough to live with for three minutes: a sawtooth would not be.
    wave = np.tanh(2.2 * tone(pitch)) + 0.22 * tone(pitch * 2)
    horn = through(through(wave, "high", 480), "low", 2600)
    out = room(horn, 0.5, 0.35, 3)
    # What rings on after the end belongs over the beginning: it goes round and round.
    whole = out[: len(pitch)].copy()
    whole[: len(out) - len(pitch)] += out[len(pitch) :]
    return whole


def squawk(seed, words):
    """A radio: the click, a voice that says nothing, the hiss after it."""
    rng = np.random.default_rng(seed)
    parts = [(0, noise(0.02, seed) * 0.8)]
    at = 0.07
    for _ in range(words):
        length_s = rng.uniform(0.09, 0.2)
        t = seconds(length_s)
        hz = rng.uniform(105, 165) * (1 + 0.12 * np.sin(2 * np.pi * rng.uniform(2, 5) * t))
        throat = np.sign(tone(hz)) + 0.3 * noise(length_s, seed + int(at * 1000))[: len(t)]
        mouth = through(throat, "band", (rng.uniform(380, 700), rng.uniform(900, 1500)))
        mouth += 0.6 * through(throat, "band", (rng.uniform(1400, 1800), rng.uniform(2000, 2700)))
        parts.append((at, mouth * np.sin(np.pi * t / length_s) ** 0.6))
        at += length_s + rng.choice([0.015, 0.02, 0.09])
    end_s = at + 0.05
    parts.append((end_s, noise(0.09, seed + 1) * np.linspace(0.5, 0.2, int(0.09 * RATE))))
    parts.append((end_s + 0.09, noise(0.015, seed + 2) * 0.9))
    speech = lay(end_s + 0.2, *parts) + 0.03 * noise(end_s + 0.2, seed + 3)[: int((end_s + 0.2) * RATE)]
    return through(np.tanh(3.5 * through(speech, "band", (420, 2900), 3)), "band", (380, 3200))


def cuffs():
    """The ratchet of a pair of handcuffs, twice."""
    parts = []
    for start, count in ((0, 7), (0.34, 9)):
        for i in range(count):
            t = seconds(0.05)
            click = through(noise(0.05, 40 + i), "band", (2600, 9000)) * decay(t, 0.006, 0.0004)
            ring = sum(np.sin(2 * np.pi * hz * t) for hz in (3150, 4720, 6900)) * decay(t, 0.012)
            parts.append((start + i * 0.026, (click + 0.16 * ring) * (0.55 + 0.45 * (i == count - 1))))
    return lay(0.75, *parts)


def hidden():
    """They have lost sight of you: two soft notes down, and air."""
    t = seconds(0.5)
    air = through(noise(0.5, 60), "band", (500, 1800)) * np.sin(np.pi * t / 0.5) ** 2 * 0.1
    return lay(0.75, (0, bell(659.3, 0.11, 0.4, 0.15)), (0.13, bell(493.9, 0.2, 0.6, 0.15)), (0, air))


def spotted():
    """And there you are again: up, short, a little rude."""
    t = seconds(0.13)
    beep = np.tanh(2.5 * tone(np.full(len(t), 988.0))) * decay(t, 0.05)
    high = np.tanh(2.5 * tone(np.full(len(t), 1318.5))) * decay(t, 0.06)
    return through(lay(0.3, (0, beep), (0.075, high)), "low", 5200)


def got_away():
    """Four notes up a string of small bells, the last one held."""
    notes = ((0, 523.3, 0.14), (0.085, 659.3, 0.14), (0.17, 784, 0.16), (0.27, 1046.5, 0.42))
    dry = lay(1.3, *((at, bell(hz, tau, 1.0, 0.3)) for at, hz, tau in notes))
    return room(dry, 0.4, 0.2, 61)


def slip():
    """A sheet of paper pushed across a counter."""
    t = seconds(0.34)
    sweep = through(noise(0.34, 70), "band", (1500, 7000)) * np.sin(np.pi * np.sqrt(t / 0.34)) ** 1.5
    flutter = 0.65 + 0.35 * np.sin(2 * np.pi * 27 * t)
    return lay(0.45, (0, sweep * flutter), (0.27, thud(180, 0.02, 0.1) * 0.25))


def spikes():
    """Four tyres letting go."""
    t = seconds(1.1)
    hiss = through(noise(1.1, 80), "band", (1800, 8000)) * np.exp(-t / 0.45)
    pops = [
        (at, through(noise(0.09, 81 + i), "low", 1700) * decay(seconds(0.09), 0.018, 0.0008) * 3)
        for i, at in enumerate((0, 0.045, 0.16, 0.2))
    ]
    return lay(1.15, (0.01, hiss * 0.35), *pops)


def tick(hz, tau_s=0.014):
    """A small wooden click, for moving something by one notch."""
    t = seconds(0.09)
    return bell(hz, tau_s, 0.09, 0.5) + 0.35 * through(noise(0.09, int(hz)), "high", 2500) * decay(t, 0.003)


def pop(low, high):
    """A bubble."""
    t = seconds(0.12)
    return tone(low + (high - low) * np.minimum(1, t / 0.05)) * decay(t, 0.028, 0.004)


def pin():
    """A drawing pin going into a map."""
    return lay(0.22, (0, tick(1900, 0.008)), (0.028, thud(240, 0.03, 0.18) * 0.9))


def unpin():
    return lay(0.2, (0, pop(420, 900) * 0.8), (0.03, tick(1500, 0.006) * 0.5))


def belt():
    """The buckle of a seat belt."""
    t = seconds(0.16)
    slide = through(noise(0.16, 90), "band", (2200, 7500)) * np.linspace(0.1, 0.4, len(t))
    catch = lay(0.1, (0, tick(2300, 0.006)), (0.022, tick(1450, 0.012)))
    return lay(0.36, (0, slide * 0.5), (0.16, catch))


def ping(root, *steps):
    """A few glass notes for a phone or a card."""
    return lay(0.9, *((i * 0.075, bell(root * 2 ** (n / 12), 0.13, 0.6, 0.2)) for i, n in enumerate(steps)))


def sweep(up):
    """Paper on paper: one card giving way to the next."""
    t = seconds(0.2)
    path = t / 0.2 if up else 1 - t / 0.2
    x = noise(0.2, 95)
    low, high = through(x, "band", (700, 2200)), through(x, "band", (2600, 7000))
    return (low * (1 - path) + high * path) * np.sin(np.pi * t / 0.2) ** 1.4


def slow_in():
    """The air goes out of the street, and the floor of the sound drops away under it."""
    t = seconds(1.5)
    drop = tone(46 + 420 * np.exp(-t / 0.16)) * np.minimum(1, t / 0.03) * np.exp(-t / 0.42)
    under = tone(23 + 210 * np.exp(-t / 0.16) + 0.6) * np.minimum(1, t / 0.05) * np.exp(-t / 0.5)
    body = np.tanh(1.9 * drop + 0.9 * under)
    # Drawn in, not blown: it swells towards the drop and is cut off by it.
    draw = seconds(0.2)
    breath = through(noise(0.2, 120), "band", (500, 5200)) * (draw / 0.2) ** 2.2
    high, low = through(noise(1.5, 121), "band", (900, 3600)), through(noise(1.5, 121), "low", 520)
    shut = np.exp(-t / 0.13)
    air = (high * shut + low * (1 - shut) * 1.3) * np.exp(-t / 0.4)
    # Something of glass in it that bends the same way, or it is only a bass drum.
    glass = sum(tone(hz * (0.36 + 0.64 * np.exp(-t / 0.3))) for hz in (1244.5, 1864.7)) * np.exp(-t / 0.22)
    return room(lay(1.75, (0, breath * 0.5), (0.17, body + 0.32 * air + 0.05 * glass)), 0.9, 0.22, 122)


def slow_out():
    """The same the other way round: it winds up, the air comes back, and it lets go."""
    t = seconds(0.62)
    way = t / 0.62
    rise = tone(46 + 380 * way**2.6) * way**1.1 * np.minimum(1, (0.62 - t) / 0.02)
    dull, open_ = through(noise(0.62, 130), "low", 520), through(noise(0.62, 130), "band", (900, 5200))
    air = (dull * (1 - way) + open_ * way**2) * way**1.6 * np.minimum(1, (0.62 - t) / 0.03)
    glass = sum(tone(hz * (0.36 + 0.64 * way**2)) for hz in (1244.5, 1864.7)) * way**3
    glass *= np.minimum(1, (0.62 - t) / 0.02)
    out = seconds(0.4)
    breath = through(noise(0.4, 131), "band", (1200, 6500)) * decay(out, 0.07, 0.004)
    let_go = bell(622.3, 0.12, 0.4, 0.2) * 0.12 + breath * 0.3 + thud(110, 0.05, 0.4) * 0.5
    return room(lay(1.05, (0, np.tanh(1.6 * rise) + 0.45 * air + 0.05 * glass), (0.6, let_go)), 0.6, 0.18, 132)


def slow_hum():
    """Being in it: a low hum that beats against itself, and somebody's heart, four times round."""
    body_s, over_s = 4.8, 1.0
    t = seconds(body_s + over_s)
    # Every one of these fits the loop a whole number of times.
    hum = sum(level * np.sin(2 * np.pi * n / body_s * t) for n, level in ((264, 1), (265, 0.8), (528, 0.5), (793, 0.22)))
    heart = np.zeros(len(t))
    for beat in range(6):
        for at_s, hz, level in ((beat * 1.2, 62, 1), (beat * 1.2 + 0.27, 74, 0.6)):
            if at_s >= body_s + over_s:
                continue
            start = int(at_s * RATE)
            # Heard from inside a chest: no edge on it at all.
            x = through(np.tanh(2.2 * thud(hz, 0.075, 0.6)), "low", 240) * level
            heart[start : start + len(x)] += x[: len(heart) - start]
    # What rings into the loop from the beat before it.
    whole = int(body_s * RATE)
    heart[: int(over_s * RATE)] = heart[whole : whole + int(over_s * RATE)]
    x = np.tanh(0.3 * hum) + 1.1 * heart
    # build.py crosses the end over the beginning by equal power. These are the same sound, which
    # would come out louder there, so it is taken off first.
    over = int(over_s * RATE)
    ramp = np.sqrt(np.linspace(0, 1, over))
    x[:over] /= ramp + ramp[::-1]
    x[whole : whole + over] /= ramp + ramp[::-1]
    return x


MAKE = {
    "slow in": slow_in,
    "slow out": slow_out,
    "slow hum": slow_hum,
    "stamp": stamp,
    "siren": siren,
    "squawk 1": lambda: squawk(11, 7),
    "squawk 2": lambda: squawk(29, 5),
    "squawk 3": lambda: squawk(47, 9),
    "cuffs": cuffs,
    "hidden": hidden,
    "spotted": spotted,
    "got away": got_away,
    "slip": slip,
    "spikes": spikes,
    "pin": pin,
    "unpin": unpin,
    "belt": belt,
    "bubble 1": lambda: pop(340, 760),
    "bubble 2": lambda: pop(400, 860),
    "bubble 3": lambda: pop(300, 690),
    "notch 1": lambda: tick(1250),
    "notch 2": lambda: tick(1400),
    "notch 3": lambda: tick(1120),
    "card up": lambda: sweep(True),
    "card down": lambda: sweep(False),
    "ping": lambda: ping(1046.5, 0, 7),
    "debt paid": lambda: ping(880, 0, 4, 7, 12),
}
