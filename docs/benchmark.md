# Signal controller benchmark

Produced by `npm run benchmark` in `smarttraffic-frontend`. 10 seeds per scenario, 900 simulated
seconds each. Cells are mean ± standard deviation across seeds; percentages are the change from fixed time.

**These are results of this simulator, not measurements of a road.** One junction, one lane per approach, and controllers that see every vehicle perfectly.

* **One road at a time:** 20% of vehicles turn left and 20% right, and traffic is 60% of the two-phase level
  because this junction carries less. Do not compare numbers across the two sections.
* **Opposite roads together:** straight-through traffic only.
* Webster is given the hourly demand set at the start. It is not told about a sudden surge.
* Average wait includes vehicles still queued at the end; travel time covers only vehicles that got through.
* Runs start with an empty junction.

## One road at a time

### Low traffic

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 35.0 ± 1.6 | 26.1 ± 4.1 (-25%) | 8.9 ± 1.5 (-75%) |
| Average travel time (s) | 49.2 ± 1.9 | 40.2 ± 4.1 (-18%) | 22.8 ± 1.5 (-54%) |
| Longest queue (vehicles) | 5.5 ± 1.2 | 4.7 ± 1.9 (-15%) | 2.5 ± 0.5 (-55%) |
| Stops per vehicle | 1.0 ± 0.1 | 1.1 ± 0.1 (+7%) | 0.4 ± 0.0 (-56%) |
| Vehicles through | 83.4 ± 12.2 | 84.9 ± 11.4 (+2%) | 86.7 ± 12.4 (+4%) |
| Throughput (per hour) | 333.6 ± 48.7 | 339.6 ± 45.5 (+2%) | 346.8 ± 49.6 (+4%) |

### Normal traffic

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 45.3 ± 7.0 | 46.0 ± 17.1 (+2%) | 20.3 ± 2.8 (-55%) |
| Average travel time (s) | 60.1 ± 7.4 | 60.1 ± 16.2 (+0%) | 34.5 ± 3.1 (-43%) |
| Longest queue (vehicles) | 11.9 ± 2.8 | 10.9 ± 5.4 (-8%) | 5.9 ± 0.9 (-50%) |
| Stops per vehicle | 1.2 ± 0.1 | 1.4 ± 0.2 (+18%) | 0.8 ± 0.1 (-30%) |
| Vehicles through | 183.9 ± 15.1 | 181.7 ± 12.9 (-1%) | 189.4 ± 15.6 (+3%) |
| Throughput (per hour) | 735.6 ± 60.3 | 726.8 ± 51.7 (-1%) | 757.6 ± 62.5 (+3%) |

### Heavy traffic

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 133.6 ± 17.9 | 117.8 ± 16.7 (-12%) | 103.6 ± 17.0 (-22%) |
| Average travel time (s) | 145.0 ± 19.7 | 132.5 ± 16.9 (-9%) | 117.8 ± 19.0 (-19%) |
| Longest queue (vehicles) | 42.6 ± 9.6 | 39.4 ± 7.0 (-8%) | 32.5 ± 4.4 (-24%) |
| Stops per vehicle | 1.1 ± 0.0 | 0.9 ± 0.0 (-24%) | 1.0 ± 0.1 (-12%) |
| Vehicles through | 292.3 ± 7.6 | 313.9 ± 11.2 (+7%) | 316.1 ± 5.6 (+8%) |
| Throughput (per hour) | 1169.2 ± 30.6 | 1255.6 ± 44.6 (+7%) | 1264.4 ± 22.4 (+8%) |

### Unequal roads

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 168.8 ± 22.6 | 56.0 ± 20.0 (-67%) | 25.7 ± 4.8 (-85%) |
| Average travel time (s) | 170.5 ± 22.3 | 70.1 ± 20.0 (-59%) | 39.6 ± 5.0 (-77%) |
| Longest queue (vehicles) | 64.4 ± 11.4 | 20.7 ± 7.3 (-68%) | 12.0 ± 4.1 (-81%) |
| Stops per vehicle | 1.0 ± 0.1 | 1.0 ± 0.1 (+0%) | 0.7 ± 0.1 (-24%) |
| Vehicles through | 173.0 ± 9.3 | 245.2 ± 10.4 (+42%) | 256.3 ± 15.2 (+48%) |
| Throughput (per hour) | 692.0 ± 37.1 | 980.8 ± 41.6 (+42%) | 1025.2 ± 60.7 (+48%) |

### Sudden surge (north, 5 to 10 min)

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 78.2 ± 12.3 | 91.3 ± 17.8 (+17%) | 27.7 ± 5.8 (-65%) |
| Average travel time (s) | 83.5 ± 9.0 | 93.2 ± 16.9 (+12%) | 41.9 ± 5.9 (-50%) |
| Longest queue (vehicles) | 30.4 ± 6.3 | 33.6 ± 5.7 (+11%) | 9.7 ± 2.9 (-68%) |
| Stops per vehicle | 1.2 ± 0.1 | 1.6 ± 0.1 (+38%) | 0.9 ± 0.1 (-23%) |
| Vehicles through | 200.5 ± 17.7 | 190.7 ± 14.9 (-5%) | 221.3 ± 21.4 (+10%) |
| Throughput (per hour) | 802.0 ± 70.9 | 762.8 ± 59.7 (-5%) | 885.2 ± 85.5 (+10%) |

### Accident (north closed for 3 min)

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 100.7 ± 15.9 | 77.0 ± 15.6 (-24%) | 34.1 ± 5.4 (-66%) |
| Average travel time (s) | 109.5 ± 14.2 | 90.2 ± 14.4 (-18%) | 48.8 ± 5.5 (-55%) |
| Longest queue (vehicles) | 30.2 ± 6.7 | 23.4 ± 5.7 (-23%) | 19.3 ± 4.6 (-36%) |
| Stops per vehicle | 1.2 ± 0.1 | 1.4 ± 0.1 (+20%) | 0.9 ± 0.1 (-25%) |
| Vehicles through | 203.5 ± 16.8 | 213.4 ± 15.4 (+5%) | 229.0 ± 17.6 (+13%) |
| Throughput (per hour) | 814.0 ± 67.4 | 853.6 ± 61.4 (+5%) | 916.0 ± 70.3 (+13%) |

### Four ambulances

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 54.4 ± 10.7 | 52.9 ± 16.4 (-3%) | 25.3 ± 4.4 (-54%) |
| Average travel time (s) | 69.3 ± 10.9 | 67.0 ± 15.8 (-3%) | 39.5 ± 4.5 (-43%) |
| Longest queue (vehicles) | 14.5 ± 4.2 | 14.1 ± 6.5 (-3%) | 7.3 ± 1.3 (-50%) |
| Stops per vehicle | 1.2 ± 0.1 | 1.4 ± 0.1 (+15%) | 0.9 ± 0.1 (-26%) |
| Vehicles through | 212.8 ± 13.9 | 211.1 ± 12.8 (-1%) | 221.0 ± 16.2 (+4%) |
| Throughput (per hour) | 851.2 ± 55.5 | 844.4 ± 51.1 (-1%) | 884.0 ± 64.7 (+4%) |
| Ambulance delay (s) | 9.5 ± 1.9 | 7.8 ± 2.5 (-18%) | 6.8 ± 1.8 (-29%) |

## Opposite roads together

### Low traffic

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 14.0 ± 1.7 | 9.5 ± 1.0 (-32%) | 4.9 ± 0.8 (-65%) |
| Average travel time (s) | 28.2 ± 1.7 | 23.5 ± 1.1 (-17%) | 18.9 ± 0.8 (-33%) |
| Longest queue (vehicles) | 5.5 ± 1.2 | 3.6 ± 0.7 (-35%) | 3.0 ± 0.7 (-45%) |
| Stops per vehicle | 0.6 ± 0.1 | 0.5 ± 0.1 (-14%) | 0.3 ± 0.0 (-56%) |
| Vehicles through | 146.8 ± 17.5 | 146.8 ± 17.5 (0%) | 148.1 ± 17.4 (+1%) |
| Throughput (per hour) | 587.2 ± 70.1 | 587.2 ± 70.1 (0%) | 592.4 ± 69.7 (+1%) |

### Normal traffic

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 16.3 ± 0.9 | 15.1 ± 2.0 (-7%) | 10.0 ± 0.5 (-39%) |
| Average travel time (s) | 30.5 ± 0.8 | 29.3 ± 2.0 (-4%) | 24.1 ± 0.5 (-21%) |
| Longest queue (vehicles) | 9.6 ± 2.4 | 7.9 ± 2.0 (-18%) | 7.5 ± 1.2 (-22%) |
| Stops per vehicle | 0.6 ± 0.0 | 0.7 ± 0.1 (+19%) | 0.4 ± 0.0 (-29%) |
| Vehicles through | 315.5 ± 14.2 | 315.3 ± 13.6 (-0%) | 315.9 ± 13.6 (+0%) |
| Throughput (per hour) | 1262.0 ± 56.7 | 1261.2 ± 54.4 (-0%) | 1263.6 ± 54.4 (+0%) |

### Heavy traffic

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 37.5 ± 9.1 | 34.9 ± 6.0 (-7%) | 28.2 ± 2.8 (-25%) |
| Average travel time (s) | 52.1 ± 9.3 | 49.2 ± 6.2 (-6%) | 42.6 ± 2.9 (-18%) |
| Longest queue (vehicles) | 24.3 ± 6.2 | 23.6 ± 4.9 (-3%) | 19.3 ± 2.5 (-21%) |
| Stops per vehicle | 0.8 ± 0.0 | 0.7 ± 0.0 (-10%) | 0.6 ± 0.0 (-19%) |
| Vehicles through | 634.0 ± 11.4 | 639.7 ± 15.8 (+1%) | 646.3 ± 17.6 (+2%) |
| Throughput (per hour) | 2536.0 ± 45.6 | 2558.8 ± 63.2 (+1%) | 2585.2 ± 70.5 (+2%) |

### Unequal roads

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 72.6 ± 17.8 | 13.2 ± 2.9 (-82%) | 9.7 ± 1.4 (-87%) |
| Average travel time (s) | 83.4 ± 17.8 | 27.3 ± 3.0 (-67%) | 23.7 ± 1.4 (-72%) |
| Longest queue (vehicles) | 53.3 ± 9.9 | 11.6 ± 3.8 (-78%) | 9.0 ± 1.9 (-83%) |
| Stops per vehicle | 0.8 ± 0.0 | 0.5 ± 0.1 (-35%) | 0.3 ± 0.0 (-58%) |
| Vehicles through | 385.3 ± 14.6 | 432.4 ± 14.2 (+12%) | 434.9 ± 13.8 (+13%) |
| Throughput (per hour) | 1541.2 ± 58.3 | 1729.6 ± 56.6 (+12%) | 1739.6 ± 55.1 (+13%) |

### Sudden surge (north, 5 to 10 min)

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 32.1 ± 8.2 | 43.6 ± 10.6 (+36%) | 14.2 ± 2.3 (-56%) |
| Average travel time (s) | 46.8 ± 8.6 | 55.4 ± 8.9 (+18%) | 28.4 ± 2.5 (-39%) |
| Longest queue (vehicles) | 27.5 ± 8.4 | 34.6 ± 9.4 (+26%) | 12.3 ± 3.7 (-55%) |
| Stops per vehicle | 0.7 ± 0.0 | 1.1 ± 0.1 (+62%) | 0.5 ± 0.0 (-28%) |
| Vehicles through | 365.8 ± 18.2 | 353.0 ± 15.1 (-3%) | 367.5 ± 19.5 (+0%) |
| Throughput (per hour) | 1463.2 ± 72.8 | 1412.0 ± 60.4 (-3%) | 1470.0 ± 78.0 (+0%) |

### Accident (north closed for 3 min)

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 46.7 ± 9.4 | 40.7 ± 9.9 (-13%) | 24.7 ± 3.4 (-47%) |
| Average travel time (s) | 61.9 ± 9.1 | 55.6 ± 9.6 (-10%) | 39.1 ± 3.5 (-37%) |
| Longest queue (vehicles) | 38.0 ± 6.3 | 30.8 ± 6.9 (-19%) | 29.0 ± 5.6 (-24%) |
| Stops per vehicle | 0.7 ± 0.0 | 1.0 ± 0.1 (+40%) | 0.5 ± 0.0 (-24%) |
| Vehicles through | 380.4 ± 13.5 | 380.2 ± 14.5 (-0%) | 384.8 ± 13.9 (+1%) |
| Throughput (per hour) | 1521.6 ± 54.2 | 1520.8 ± 58.0 (-0%) | 1539.2 ± 55.7 (+1%) |

### Four ambulances

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 18.2 ± 1.3 | 17.2 ± 4.1 (-5%) | 12.7 ± 1.4 (-30%) |
| Average travel time (s) | 32.2 ± 1.4 | 31.5 ± 4.2 (-2%) | 26.7 ± 1.5 (-17%) |
| Longest queue (vehicles) | 11.2 ± 2.3 | 9.9 ± 4.0 (-12%) | 9.0 ± 1.9 (-20%) |
| Stops per vehicle | 0.7 ± 0.0 | 0.8 ± 0.1 (+14%) | 0.5 ± 0.0 (-24%) |
| Vehicles through | 358.8 ± 15.4 | 364.1 ± 13.5 (+1%) | 365.4 ± 15.7 (+2%) |
| Throughput (per hour) | 1435.2 ± 61.6 | 1456.4 ± 54.0 (+1%) | 1461.6 ± 62.8 (+2%) |
| Ambulance delay (s) | 6.4 ± 1.6 | 4.8 ± 1.1 (-24%) | 6.0 ± 2.7 (-7%) |
