# The labels of the factory

| Label                      | Meaning                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| `factory:working`          | A run is going on.                                                                                |
| `factory:needs-discussion` | A question on the issue waits for the human's answer.                                             |
| `factory:needs-human`      | It waits for something only a human can do, such as giving access or a decision on open findings. |
| `factory:refinement`       | The factory opened it to improve the project or itself.                                           |

An issue has at most one of the first three. If both of the waiting ones fit, take `factory:needs-discussion`. Create a missing label with `gh label create`.
