
pipeline {
    agent any

    tools {
        nodejs 'NodeJS-22'
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                dir('backend') {
                    sh 'npm ci'
                }
            }
        }

        stage('Run Unit Tests') {
            steps {
                dir('backend') {
                    sh 'npm test -- --coverage'
                }
            }
        }

        stage('SonarQube Analysis') {
            steps {
                withCredentials([string(
                    credentialsId: 'sonar-token',
                    variable: 'SONAR_TOKEN'
                )]) {
                    sh '''
                        docker run --rm \
                          -e SONAR_HOST_URL="https://sonarcloud.io" \
                          -e SONAR_TOKEN="$SONAR_TOKEN" \
                          -v "$WORKSPACE:/usr/src" \
                          sonarsource/sonar-scanner-cli
                    '''
                }
            }
        }

        stage('Trivy Filesystem Scan') {
            steps {
                sh '''
                    trivy fs \
                      --scanners vuln,misconfig,secret \
                      --severity HIGH,CRITICAL \
                      --exit-code 1 \
                      .
                '''
            }
        }

        stage('Docker Image Build') {
            steps {
                sh '''
                    docker build \
                      -t taskflow:${BUILD_NUMBER} \
                      -f backend/Dockerfile .
                '''
            }
        }

        stage('Trivy Image Scan') {
            steps {
                sh '''
                    trivy image \
                      --severity HIGH,CRITICAL \
                      --exit-code 1 \
                      taskflow:${BUILD_NUMBER}
                '''
            }
        }

        stage('Push Image to Docker Hub') {
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'dockerhub-creds',
                    usernameVariable: 'DOCKER_USER',
                    passwordVariable: 'DOCKER_PASS'
                )]) {
                    sh '''
                        set +x

                        echo "$DOCKER_PASS" | docker login \
                          -u "$DOCKER_USER" --password-stdin

                        docker tag taskflow:${BUILD_NUMBER} \
                          "$DOCKER_USER/taskflow:${BUILD_NUMBER}"

                        docker push "$DOCKER_USER/taskflow:${BUILD_NUMBER}"

                        docker tag taskflow:${BUILD_NUMBER} \
                          "$DOCKER_USER/taskflow:latest"

                        docker push "$DOCKER_USER/taskflow:latest"

                        docker logout
                    '''
                }
            }
        }

        stage('Deploy to Kubernetes') {
            steps {
                sh '''
                    kubectl apply -f k8s/deployment.yaml
                    kubectl apply -f k8s/service.yaml

                    kubectl set image deployment/taskflow \
                      taskflow=rono23/taskflow:${BUILD_NUMBER}

                    kubectl rollout status deployment/taskflow \
                      --timeout=180s
                '''
            }
        }

        stage('Deploy to EC2') {
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'dockerhub-creds',
                    usernameVariable: 'DOCKER_USER',
                    passwordVariable: 'DOCKER_PASS'
                )]) {
                    sh '''
                        set +x

                        sudo mkdir -p /opt/taskflow

                        sudo cp docker-compose.prod.yml /opt/taskflow/

                        sudo tee /opt/taskflow/.env > /dev/null <<EOF
DOCKERHUB_USERNAME=${DOCKER_USER}
IMAGE_TAG=${BUILD_NUMBER}
EOF

                        echo "$DOCKER_PASS" | docker login \
                          -u "$DOCKER_USER" --password-stdin

                        cd /opt/taskflow

                        docker compose -f docker-compose.prod.yml pull

                        docker compose -f docker-compose.prod.yml up -d

                        docker logout
                    '''
                }
            }
        }

        stage('Deployment Verification') {
            steps {
                sh '''
                    echo "Checking Docker containers..."

                    cd /opt/taskflow

                    docker compose -f docker-compose.prod.yml ps

                    echo "Checking container status..."

                    docker compose -f docker-compose.prod.yml ps --all

                    echo "Checking application endpoint..."

                    curl -f --retry 5 --retry-delay 5 \
                      http://localhost:5500/ || exit 1

                    echo "TaskFlow deployment verification successful!"
                '''
            }
        }

        stage('Build Information') {
            steps {
                sh 'git log -1 --oneline'
                echo 'TaskFlow CI/CD pipeline completed!'
            }
        }
    }

    post {
        success {
            echo 'CI/CD pipeline successful!'
        }

        failure {
            echo 'CI/CD pipeline failed. Check console output.'
        }

        always {
            echo 'TaskFlow pipeline execution finished.'
        }
    }
}
