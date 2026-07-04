# Operator-Time Instrumentation (Move 10)
`src/leads/output/operatorTime.ts`. Measures the human cost of turning findings into
accepted outputs. OperatorWorkRecord across 9 work types; distinguishes ACTIVE time
from queue/wait time; never fabricates timing (makeWorkRecord rejects invalid
intervals); reports missing-timing coverage. Computes accepted-edges/leads/opportunity-
leads per operator hour + review-minutes per accepted-edge / rejected-item — so the
commercial-yield pilot reports real operator-hour economics, not only automated counts.
