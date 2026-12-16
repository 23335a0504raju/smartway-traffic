# Signal controller benchmark

Produced by `npm run benchmark` in `smarttraffic-frontend`. 10 seeds per scenario, 900 simulated
seconds each. Cells are mean ± standard deviation across seeds; percentages are the change from fixed time.

**These are results of this simulator, not measurements of a road.** One junction, one lane per approach,
straight-through traffic, and controllers that see every vehicle perfectly.

* Webster is given the hourly demand set at the start. It is not told about a sudden surge.
* Average wait includes vehicles still queued at the end; travel time covers only vehicles that got through.
* Runs start with an empty junction.

## Low traffic

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 14.0 ± 1.7 | 9.5 ± 1.0 (-32%) | 4.9 ± 0.8 (-65%) |
| Average travel time (s) | 28.2 ± 1.7 | 23.5 ± 1.1 (-17%) | 18.9 ± 0.8 (-33%) |
| Longest queue (vehicles) | 5.5 ± 1.2 | 3.6 ± 0.7 (-35%) | 3.0 ± 0.7 (-45%) |
| Stops per vehicle | 0.6 ± 0.1 | 0.5 ± 0.1 (-14%) | 0.3 ± 0.0 (-56%) |
| Vehicles through | 146.8 ± 17.5 | 146.8 ± 17.5 (0%) | 148.1 ± 17.4 (+1%) |
| Throughput (per hour) | 587.2 ± 70.1 | 587.2 ± 70.1 (0%) | 592.4 ± 69.7 (+1%) |

## Normal traffic

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 16.3 ± 0.9 | 15.1 ± 2.0 (-7%) | 9.7 ± 0.5 (-41%) |
| Average travel time (s) | 30.5 ± 0.8 | 29.3 ± 2.0 (-4%) | 23.7 ± 0.5 (-22%) |
| Longest queue (vehicles) | 9.6 ± 2.4 | 7.9 ± 2.0 (-18%) | 6.2 ± 0.8 (-35%) |
| Stops per vehicle | 0.6 ± 0.0 | 0.7 ± 0.1 (+19%) | 0.4 ± 0.0 (-29%) |
| Vehicles through | 315.5 ± 14.2 | 315.3 ± 13.6 (-0%) | 315.3 ± 13.6 (-0%) |
| Throughput (per hour) | 1262.0 ± 56.7 | 1261.2 ± 54.4 (-0%) | 1261.2 ± 54.3 (-0%) |

## Heavy traffic

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 37.5 ± 9.1 | 34.9 ± 6.0 (-7%) | 29.8 ± 3.7 (-21%) |
| Average travel time (s) | 52.1 ± 9.3 | 49.2 ± 6.2 (-6%) | 44.2 ± 3.8 (-15%) |
| Longest queue (vehicles) | 24.3 ± 6.2 | 23.6 ± 4.9 (-3%) | 19.5 ± 3.0 (-20%) |
| Stops per vehicle | 0.8 ± 0.0 | 0.7 ± 0.0 (-10%) | 0.7 ± 0.0 (-10%) |
| Vehicles through | 634.0 ± 11.4 | 639.7 ± 15.8 (+1%) | 643.3 ± 17.5 (+1%) |
| Throughput (per hour) | 2536.0 ± 45.6 | 2558.8 ± 63.2 (+1%) | 2573.2 ± 69.8 (+1%) |

## Unequal roads

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 72.6 ± 17.8 | 13.2 ± 2.9 (-82%) | 9.5 ± 1.3 (-87%) |
| Average travel time (s) | 83.4 ± 17.8 | 27.3 ± 3.0 (-67%) | 23.5 ± 1.3 (-72%) |
| Longest queue (vehicles) | 53.3 ± 9.9 | 11.6 ± 3.8 (-78%) | 7.4 ± 1.3 (-86%) |
| Stops per vehicle | 0.8 ± 0.0 | 0.5 ± 0.1 (-35%) | 0.3 ± 0.0 (-59%) |
| Vehicles through | 385.3 ± 14.6 | 432.4 ± 14.2 (+12%) | 435.9 ± 14.6 (+13%) |
| Throughput (per hour) | 1541.2 ± 58.3 | 1729.6 ± 56.6 (+12%) | 1743.6 ± 58.3 (+13%) |

## Sudden surge (north, 5 to 10 min)

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 32.1 ± 8.2 | 43.6 ± 10.6 (+36%) | 13.7 ± 2.4 (-57%) |
| Average travel time (s) | 46.8 ± 8.6 | 55.4 ± 8.9 (+18%) | 27.8 ± 2.6 (-40%) |
| Longest queue (vehicles) | 27.5 ± 8.4 | 34.6 ± 9.4 (+26%) | 11.2 ± 3.9 (-59%) |
| Stops per vehicle | 0.7 ± 0.0 | 1.1 ± 0.1 (+62%) | 0.5 ± 0.0 (-28%) |
| Vehicles through | 365.8 ± 18.2 | 353.0 ± 15.1 (-3%) | 368.0 ± 19.1 (+1%) |
| Throughput (per hour) | 1463.2 ± 72.8 | 1412.0 ± 60.4 (-3%) | 1472.0 ± 76.4 (+1%) |

## Accident (north closed for 3 min)

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 46.7 ± 9.4 | 40.7 ± 9.9 (-13%) | 24.5 ± 4.0 (-48%) |
| Average travel time (s) | 61.9 ± 9.1 | 55.6 ± 9.6 (-10%) | 39.0 ± 4.1 (-37%) |
| Longest queue (vehicles) | 38.0 ± 6.3 | 30.8 ± 6.9 (-19%) | 28.7 ± 6.2 (-24%) |
| Stops per vehicle | 0.7 ± 0.0 | 1.0 ± 0.1 (+40%) | 0.6 ± 0.0 (-22%) |
| Vehicles through | 380.4 ± 13.5 | 380.2 ± 14.5 (-0%) | 384.9 ± 14.6 (+1%) |
| Throughput (per hour) | 1521.6 ± 54.2 | 1520.8 ± 58.0 (-0%) | 1539.6 ± 58.5 (+1%) |

## Four ambulances

| Measure | Fixed time | Webster's method | Queue-based |
|---|---|---|---|
| Average wait (s) | 18.2 ± 1.3 | 17.2 ± 4.1 (-5%) | 11.9 ± 1.5 (-35%) |
| Average travel time (s) | 32.2 ± 1.4 | 31.5 ± 4.2 (-2%) | 26.0 ± 1.5 (-19%) |
| Longest queue (vehicles) | 11.2 ± 2.3 | 9.9 ± 4.0 (-12%) | 8.1 ± 2.5 (-28%) |
| Stops per vehicle | 0.7 ± 0.0 | 0.8 ± 0.1 (+14%) | 0.5 ± 0.1 (-25%) |
| Vehicles through | 358.8 ± 15.4 | 364.1 ± 13.5 (+1%) | 366.3 ± 14.3 (+2%) |
| Throughput (per hour) | 1435.2 ± 61.6 | 1456.4 ± 54.0 (+1%) | 1465.2 ± 57.0 (+2%) |
| Ambulance delay (s) | 6.4 ± 1.6 | 4.8 ± 1.1 (-24%) | 6.2 ± 1.9 (-3%) |
