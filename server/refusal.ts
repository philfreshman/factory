const REFUSAL_NAME = "Refusal";
const UNEXPECTED = 500;

/** Something the person can solve. The app shows the message as it is. */
export class Refusal extends Error {
    override readonly name = REFUSAL_NAME;
    readonly status: number;

    constructor(message: string, status = 409) {
        super(message);
        this.status = status;
    }
}

/**
 * The status for any error. Not with `instanceof`: a change that goes on after a restart of the
 * server throws the class of the code before.
 */
export function statusOf(error: unknown): number {
    const isRefusal = error instanceof Error && error.name === REFUSAL_NAME && "status" in error;
    return isRefusal ? Number(error.status) : UNEXPECTED;
}
