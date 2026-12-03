"""Train and export the small 8×8 CNN used by the interactive experiment."""

import argparse
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import torch
from torch import nn


def read_digits(archive, filename):
    with archive.open(filename) as file:
        data = np.loadtxt(file, delimiter=',', dtype=np.float32)
    pixels = torch.tensor(data[:, :-1].reshape(-1, 1, 8, 8) / 16)
    labels = torch.tensor(data[:, -1], dtype=torch.long)
    return pixels, labels


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('dataset', type=Path, help='UCI optical recognition digits ZIP')
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.manual_seed(76)
    with ZipFile(args.dataset) as archive:
        x_train, y_train = read_digits(archive, 'optdigits.tra')
        x_test, y_test = read_digits(archive, 'optdigits.tes')
    cnn = nn.Sequential(
        nn.Conv2d(1, 6, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
        nn.Flatten(), nn.Linear(6 * 4 * 4, 10),
    )
    loss = nn.CrossEntropyLoss()
    optimizer = torch.optim.Adam(cnn.parameters(), lr=.008)
    for _ in range(55):
        for indices in torch.randperm(len(x_train)).split(128):
            optimizer.zero_grad()
            loss(cnn(x_train[indices]), y_train[indices]).backward()
            optimizer.step()
    cnn.eval()
    with torch.no_grad():
        logits = cnn(x_test)
        correct = logits.argmax(dim=1) == y_test
        samples = []
        for digit in range(10):
            i = int(torch.where(correct & (y_test == digit))[0][0])
            samples.append({
                'digit': digit, 'index': i,
                'pixels': x_test[i].flatten().tolist(), 'logits': logits[i].tolist(),
            })
    stats = {'trainCount': len(x_train), 'testCount': len(x_test), 'testCorrect': int(correct.sum())}
    model = {
        'kernels': cnn[0].weight.detach().reshape(6, 9).tolist(),
        'convBias': cnn[0].bias.detach().tolist(),
        'weights': cnn[4].weight.detach().tolist(),
        'bias': cnn[4].bias.detach().tolist(),
        'samples': samples,
        'stats': stats,
    }
    output = Path(__file__).resolve().parents[1] / 'public' / 'samples' / 'digit-model.json'
    output.write_text(json.dumps(model, separators=(',', ':')), encoding='utf-8')
    print(f"{stats['testCorrect']}/{stats['testCount']} official test samples correct")


if __name__ == '__main__':
    main()
