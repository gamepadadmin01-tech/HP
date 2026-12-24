// Wheel mode: how far the wheel is turned from its middle, over several turns (900 degrees = 2.5 turns lock to lock).
// Mirror of WheelTravel in the phone's GyroAngle.kt, for the page's own tilt (USB debugging, and the tilt bar). Same table
// of tests: wheel-travel.test.mjs and WheelTravelTest.kt.
//
// The sensor gives an angle, not which TURN it is in, so turns are counted from reading to reading. One turn wrong = the car
// steers to one side with the phone held straight, so counting begins only once the phone has been about straight, and
// begins again after anything that may have lost the count.

/** The same angle between -180 and 180. */
export const shortestTurn = (deg: number) => ((deg + 180) % 360 + 360) % 360 - 180;

export class WheelTravel {
  private travel = 0;
  private counting = false;
  private frame: number | undefined;
  private lastMs = 0;

  /** Another middle (CALIBRATE), tilt switched off, controller opened. */
  restart() { this.counting = false; }

  /** `delta` = the phone's angle minus the middle, any number of whole turns out. `frame` = the phone's count of fresh
   *  starts (MainActivity.rollFrame: sensor was off, screen turned round, phone came up from lying flat). */
  next(delta: number, frame: number | undefined, nowMs: number): number {
    const near = shortestTurn(delta);
    if (frame !== this.frame || nowMs - this.lastMs > 1000) this.counting = false;   // no reading for a second: it may be anywhere
    this.travel = this.counting ? near + 360 * Math.round((this.travel - near) / 360) : near;
    if (Math.abs(near) < 45) this.counting = true;
    this.frame = frame; this.lastMs = nowMs;
    return this.travel;
  }
}
