import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface DecisionProps {
    hasChanges: boolean;
    onKeep: () => void;
    onDiscard: () => void;
}

export function Decision({ hasChanges, onKeep, onDiscard }: DecisionProps) {
    if (!hasChanges) {
        return (
            <Button variant="outline" onClick={onKeep}>
                End the conversation
            </Button>
        );
    }
    return (
        <div className="flex gap-2">
            <Button className="flex-1" onClick={onKeep}>
                Keep
            </Button>
            <AlertDialog>
                <AlertDialogTrigger render={<Button variant="destructive" className="flex-1" />}>
                    Discard
                </AlertDialogTrigger>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Discard this change?</AlertDialogTitle>
                        <AlertDialogDescription>
                            The files go back to how they were before the first request. You can't
                            undo this.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Go back</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={onDiscard}>
                            Discard the change
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
